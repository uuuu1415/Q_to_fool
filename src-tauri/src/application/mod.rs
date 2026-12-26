//! 受信任的本地 Rust 用例。连接、主体和归属由宿主绑定，不向 WebView 暴露写库接口。

mod execute;

use crate::storage::Database;
use learning_core::activity::{
    AssessmentId, HelpOutcome, Step, StepId, SubmissionId, Work, WorkId,
};
use learning_core::assessment::Author;
use learning_core::content::Rubric;
use learning_core::projection::History;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::path::Path;
use thiserror::Error;

#[cfg(test)]
mod tests;

#[derive(Debug, Clone, Copy)]
pub struct Scope {
    pub workspace: u32,
    pub learner: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct OperationId(pub i64);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Receipt {
    pub operation: OperationId,
    pub revision: u32,
}

#[derive(Debug, Serialize)]
pub enum Answer {
    New(Work),
    Sealed(WorkId),
}

#[derive(Debug, Serialize)]
pub struct Submission {
    pub step: StepId,
    pub id: SubmissionId,
    pub assessment: AssessmentId,
    pub answer: Answer,
}

#[derive(Debug, Serialize)]
pub enum Command {
    Open(Step),
    Seal {
        step: StepId,
        work: Work,
    },
    RequestHelp {
        step: StepId,
        id: u32,
        position: u32,
        material: String,
    },
    ResolveHelp {
        step: StepId,
        id: u32,
        outcome: HelpOutcome,
    },
    Submit(Vec<Submission>),
    Regrade {
        step: StepId,
        submission: SubmissionId,
        replaces: AssessmentId,
        assessment: AssessmentId,
        rubric: Rubric,
        reason: String,
    },
}

#[derive(Debug, Error)]
pub enum Error {
    #[error("操作 ID 已用于不同请求")]
    OperationConflict,
    #[error("版本已变化，当前版本为 {0}")]
    Stale(u32),
    #[error("步骤已经提交")]
    AlreadySubmitted,
    #[error("找不到步骤")]
    MissingStep,
    #[error("无效的学习操作：{0}")]
    Invalid(&'static str),
    #[error("数据库正在被使用")]
    Busy,
    #[error("SQLite 错误：{0}")]
    Database(#[source] rusqlite::Error),
    #[error("请求编码失败：{0}")]
    Encoding(#[from] serde_json::Error),
    #[error("系统时间无效：{0}")]
    Clock(#[from] std::time::SystemTimeError),
}

pub type Result<T> = std::result::Result<T, Error>;

impl From<&'static str> for Error {
    fn from(message: &'static str) -> Self {
        Self::Invalid(message)
    }
}

pub struct LearningLog {
    db: Database,
    actor: Author,
}

impl LearningLog {
    pub fn open(path: &Path, scope: Scope, actor: Author) -> Result<Self> {
        Ok(Self {
            db: Database::open(path, scope)?,
            actor,
        })
    }

    pub fn revision(&self) -> Result<u32> {
        self.db.revision()
    }

    pub fn receipt(&self, op: OperationId) -> Result<Option<Receipt>> {
        self.db.receipt(op, self.actor)
    }

    /// 同一次操作重试必须保留意图和原基线。回执只保存摘要，不复制答案。
    pub fn execute(&mut self, op: OperationId, base: u32, command: &Command) -> Result<Receipt> {
        if self.actor != Author::Learner {
            let claims_learner = match command {
                Command::Seal { work, .. } => work.author == Author::Learner,
                Command::Submit(items) => items.iter().any(|item| {
                    matches!(&item.answer,
                    Answer::New(work) if work.author==Author::Learner)
                }),
                _ => false,
            };
            if claims_learner {
                return Err(Error::Invalid("代理不能代签学习者作品"));
            }
        }
        let bytes = serde_json::to_vec(&(self.actor, base, command))?;
        let intent = Sha256::digest(bytes);
        self.db.commit(op, base, self.actor, &intent, |batch| {
            execute::apply(batch, command)
        })
    }

    /// 清空界面缓存后，按打开步骤的版本号分页找回步骤。首次读取传 0。
    pub fn steps(&self, after: u32, limit: u32) -> Result<Vec<(u32, StepId)>> {
        self.db.steps(after, limit)
    }

    /// 截止版本包含该批次的全部事件，None 表示当前版本。
    pub fn history(&self, step: StepId, through: Option<u32>) -> Result<History> {
        self.db.history(step, through)
    }
}
