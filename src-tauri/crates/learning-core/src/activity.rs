use crate::assessment::Author;
use crate::content::{Product, Report, Rubric, Task};
use crate::projection::History;
use serde::Serialize;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct StepId(pub u32);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct WorkId(pub u32);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct SubmissionId(pub u32);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct AssessmentId(pub u32);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum Purpose {
    Experiment,
    Practice,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Step {
    pub id: StepId,
    pub activity: u32,
    pub purpose: Purpose,
    pub task: Task,
    pub initial: Rubric,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Work {
    pub id: WorkId,
    pub author: Author,
    pub answer: Product,
    /// 步骤内实际发生顺序，由宿主在观察到行为时分配，独立于入库顺序。
    pub position: u32,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub enum HelpOutcome {
    Shown { position: u32 },
    Cancelled,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Evaluation {
    pub id: AssessmentId,
    pub submission: SubmissionId,
    pub rubric: Rubric,
    pub report: Report,
    pub replaces: Option<AssessmentId>,
    pub reason: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Event {
    Opened,
    Sealed(Work),
    HelpRequested {
        id: u32,
        position: u32,
        material: String,
    },
    HelpResolved {
        id: u32,
        outcome: HelpOutcome,
    },
    Submitted {
        id: SubmissionId,
        work: Work,
    },
    Evaluated(Evaluation),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Record {
    pub revision: u32,
    pub index: u32,
    pub recorded_ms: i64,
    pub actor: Author,
    pub event: Event,
}

impl History {
    fn occupied(&self, position: u32) -> bool {
        self.records.iter().any(|r| match &r.event {
            Event::Sealed(w) | Event::Submitted { work: w, .. } => w.position == position,
            Event::HelpRequested { position: p, .. }
            | Event::HelpResolved {
                outcome: HelpOutcome::Shown { position: p },
                ..
            } => *p == position,
            _ => false,
        })
    }

    pub fn validate_work(&self, work: &Work) -> Result<(), &'static str> {
        self.step.task.validate_product(&work.answer)?;
        if self.occupied(work.position) {
            return Err("作品与已有行为位置冲突");
        }
        if self
            .records
            .iter()
            .any(|r| matches!(&r.event, Event::Sealed(w) if work.position<=w.position))
        {
            return Err("新作品必须在首答之后");
        }
        Ok(())
    }

    pub fn validate_seal(&self, work: &Work) -> Result<(), &'static str> {
        let view = self.view()?;
        if view.sealed.is_some() || view.submitted.is_some() {
            return Err("已有首答或提交");
        }
        self.validate_work(work)
    }

    pub fn validate_request(
        &self,
        id: u32,
        position: u32,
        material: &str,
    ) -> Result<(), &'static str> {
        if material.trim().is_empty() || self.occupied(position) {
            return Err("提示内容为空或位置冲突");
        }
        if self
            .records
            .iter()
            .any(|r| matches!(r.event,Event::HelpRequested{id:key,..} if key==id))
        {
            return Err("提示请求已存在");
        }
        Ok(())
    }

    pub fn validate_resolution(&self, id: u32, outcome: HelpOutcome) -> Result<(), &'static str> {
        for record in self.records.iter().rev() {
            match record.event {
                Event::HelpResolved { id: key, .. } if key == id => return Err("提示已经确认"),
                Event::HelpRequested {
                    id: key, position, ..
                } if key == id => {
                    if let HelpOutcome::Shown { position: shown } = outcome
                        && (shown <= position || self.occupied(shown))
                    {
                        return Err("提示展示位置无效");
                    }
                    return Ok(());
                }
                _ => (),
            }
        }
        Err("找不到对应的提示请求")
    }

    pub fn regrade(
        &self,
        submission: SubmissionId,
        replaces: AssessmentId,
        id: AssessmentId,
        rubric: &Rubric,
        reason: &str,
    ) -> Result<Evaluation, &'static str> {
        let previous = self
            .records
            .iter()
            .rev()
            .find_map(|r| match &r.event {
                Event::Evaluated(e) => Some(e),
                _ => None,
            })
            .ok_or("没有可更正的评定")?;
        if previous.id != replaces || previous.submission != submission {
            return Err("改判必须指向原提交的当前评定");
        }
        if rubric.version <= previous.rubric.version || reason.trim().is_empty() {
            return Err("更正需要新判据版本、答案和原因");
        }
        self.step.task.validate(rubric)?;
        let answer = self.view()?.submitted.ok_or("没有终答")?;
        Ok(Evaluation {
            id,
            submission,
            rubric: rubric.clone(),
            report: self.step.task.assess(rubric, &answer.work.answer)?,
            replaces: Some(replaces),
            reason: Some(reason.into()),
        })
    }
}
