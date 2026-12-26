use super::{Answer, Command, Error, Result};
use crate::storage::Batch;
use learning_core::activity::Evaluation;

/// 只编排本地确定性操作。模型请求等外部调用不得持有此事务。
pub(super) fn apply(batch: Batch<'_>, command: &Command) -> Result<()> {
    match command {
        Command::Open(step) => {
            step.task.validate(&step.initial)?;
            batch.open(step)
        }
        Command::Seal { step, work } => {
            let history = batch.load(*step)?;
            history.validate_seal(work)?;
            batch.seal(*step, work)
        }
        Command::RequestHelp {
            step,
            id,
            position,
            material,
        } => {
            let history = batch.load(*step)?;
            history.validate_request(*id, *position, material)?;
            batch.request(*step, *id, *position, material)
        }
        Command::ResolveHelp { step, id, outcome } => {
            let history = batch.load(*step)?;
            history.validate_resolution(*id, *outcome)?;
            batch.resolve(*step, *id, *outcome)
        }
        Command::Submit(items) => {
            if items.is_empty() {
                return Err(Error::Invalid("提交批次为空"));
            }
            let mut activity = None;
            for (i, item) in items.iter().enumerate() {
                let history = batch.load(item.step)?;
                if activity
                    .replace(history.step.activity)
                    .is_some_and(|a| a != history.step.activity)
                {
                    return Err(Error::Invalid("不同活动不能整组提交"));
                }
                let view = history.view()?;
                if view.submitted.is_some() {
                    return Err(Error::AlreadySubmitted);
                }
                let (work, reuse) = match &item.answer {
                    Answer::New(work) => {
                        history.validate_work(work)?;
                        (work, false)
                    }
                    Answer::Sealed(id) => {
                        let sealed = view
                            .sealed
                            .filter(|e| e.work.id == *id)
                            .ok_or(Error::Invalid("首答与步骤不匹配"))?;
                        (sealed.work, true)
                    }
                };
                batch.submit(
                    item.step,
                    2 * i,
                    work,
                    reuse,
                    &Evaluation {
                        id: item.assessment,
                        submission: item.id,
                        rubric: view.rubric.clone(),
                        report: history.step.task.assess(view.rubric, &work.answer)?,
                        replaces: None,
                        reason: None,
                    },
                )?;
            }
            Ok(())
        }
        Command::Regrade {
            step,
            submission,
            replaces,
            assessment,
            rubric,
            reason,
        } => {
            let history = batch.load(*step)?;
            let replacement =
                history.regrade(*submission, *replaces, *assessment, rubric, reason)?;
            batch.rubric(&history.step.task, rubric)?;
            batch.grade(*step, 0, &replacement)
        }
    }
}
