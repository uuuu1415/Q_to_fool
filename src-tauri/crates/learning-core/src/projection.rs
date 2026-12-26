//! 调用方按步骤及登记截止版本读取有序事实。迟到的帮助确认按实际顺序归因。

use crate::activity::{Event, HelpOutcome, Purpose, Record, Step, Work};
use crate::assessment::{Assistance, supports_independent_attempt};
use crate::content::{Report, Rubric};
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Evidence<'a> {
    pub work: &'a Work,
    pub assistance: Assistance,
    pub report: Report,
}

impl Evidence<'_> {
    pub fn independent(&self) -> bool {
        supports_independent_attempt(self.work.author, self.assistance)
    }
}

#[derive(Debug, PartialEq, Eq)]
pub struct View<'a> {
    pub rubric: &'a Rubric,
    pub sealed: Option<Evidence<'a>>,
    pub submitted: Option<Evidence<'a>>,
    pub official_result: Option<bool>,
}

#[derive(Debug, PartialEq, Eq)]
pub struct History {
    pub step: Step,
    pub records: Vec<Record>,
}

impl History {
    /// 存储层保证每次改判都指向当前评定，不能以到达时间覆盖分叉。
    pub fn view(&self) -> Result<View<'_>, &'static str> {
        let mut rubric = &self.step.initial;
        let mut sealed = None;
        let mut submitted = None;
        let mut help = HashMap::new();
        let mut first_shown = None;
        let mut result = None;
        for record in &self.records {
            match &record.event {
                Event::Opened => {}
                Event::Sealed(work) => sealed = Some(work),
                Event::HelpRequested { id, position, .. } => {
                    help.insert(id, *position);
                }
                Event::HelpResolved { id, outcome } => {
                    help.remove(id);
                    if let HelpOutcome::Shown { position } = outcome {
                        first_shown =
                            Some(first_shown.map_or(*position, |old: u32| old.min(*position)));
                    }
                }
                Event::Submitted { work, .. } => submitted = Some(work),
                Event::Evaluated(evaluation) => {
                    rubric = &evaluation.rubric;
                    result = Some(&evaluation.report);
                }
            }
        }

        let assistance_for = |work: &Work| {
            if first_shown.is_some_and(|p| p < work.position) {
                Assistance::Presented
            } else if help.values().any(|p| *p < work.position) {
                Assistance::Unknown
            } else {
                Assistance::NoneObserved
            }
        };

        let sealed = if let Some(work) = sealed {
            Some(Evidence {
                work,
                assistance: assistance_for(work),
                report: self.step.task.assess(rubric, &work.answer)?,
            })
        } else {
            None
        };
        // 终答直接取已登记的评定，历史重放不重新给终答判分。
        let submitted = match (submitted, result) {
            (Some(work), Some(report)) => Some(Evidence {
                work,
                assistance: assistance_for(work),
                report: report.clone(),
            }),
            (None, None) => None,
            _ => return Err("提交与评定记录不完整"),
        };
        Ok(View {
            rubric,
            sealed,
            submitted,
            official_result: match self.step.purpose {
                Purpose::Experiment => None,
                Purpose::Practice => result.map(|r| r.correct),
            },
        })
    }
}
