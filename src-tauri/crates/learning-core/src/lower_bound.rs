//! 非降序数组的左边界。待探测区间为 [lo, hi)，答案可能等于 hi。
use serde::{Deserialize, Serialize};
use std::ops::Range;

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Problem {
    pub values: Vec<i64>,
    pub target: i64,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Goal {
    Index,
    IndexAndProof,
}

/// 由学习者选定的舍弃依据。自由文本单独保留，不参与自动判定。
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Reason {
    /// 有序且中点值小于目标，所以直到中点都不可能满足条件。
    PrefixBelowTarget,
    /// 中点值已达标，左边可能更早达标，中点仍是答案上界。
    BoundaryAtOrBeforeMid,
    /// 命中相等值就能断定它是首个匹配（常见误解）。
    EqualMeansFirst,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Probe {
    pub mid: usize,
    pub next: Range<usize>,
    pub reason: Option<Reason>,
    pub explanation: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Solution {
    pub index: usize,
    /// 初始区间由题面决定，每次操作后的区间就是下一步的输入。
    pub probes: Vec<Probe>,
    pub explanation: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Issue {
    AfterTermination,
    InvalidMidpoint,
    WrongInterval,
    WrongReason,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum Finding {
    Verified,
    NotRequired,
    /// 第一个缺失或错误的操作序号，从 1 开始。
    Missing(usize),
    /// 轨迹在此处失效，不能继续核验整条推理。
    Unassessable(usize),
    Incorrect(usize, Issue),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Feedback {
    pub index_correct: bool,
    pub operations: Finding,
    pub reasons: Finding,
}

impl Feedback {
    pub fn passes(&self, goal: Goal) -> bool {
        self.index_correct
            && (goal == Goal::Index
                || (self.operations == Finding::Verified
                    && matches!(self.reasons, Finding::Verified | Finding::NotRequired)))
    }
}

impl Problem {
    pub fn check(&self, solution: &Solution) -> Feedback {
        let index = self.values.partition_point(|x| *x < self.target);
        let mut feedback = Feedback {
            index_correct: solution.index == index,
            operations: Finding::Verified,
            reasons: if self.values.is_empty() {
                Finding::NotRequired
            } else {
                Finding::Verified
            },
        };
        let (mut lo, mut hi) = (0, self.values.len());
        for (i, probe) in solution.probes.iter().enumerate() {
            let step = i + 1;
            if lo == hi {
                feedback.operations = Finding::Incorrect(step, Issue::AfterTermination);
                break;
            }
            let width = hi - lo;
            if probe.mid != lo + width / 2 && probe.mid != lo + (width - 1) / 2 {
                feedback.operations = Finding::Incorrect(step, Issue::InvalidMidpoint);
                if feedback.reasons == Finding::Verified {
                    feedback.reasons = Finding::Unassessable(step);
                }
                break;
            }

            let (next, reason) = if self.values[probe.mid] < self.target {
                (probe.mid + 1..hi, Reason::PrefixBelowTarget)
            } else {
                (lo..probe.mid, Reason::BoundaryAtOrBeforeMid)
            };
            match probe.reason {
                Some(r) if r != reason && !matches!(feedback.reasons, Finding::Incorrect(..)) => {
                    feedback.reasons = Finding::Incorrect(step, Issue::WrongReason)
                }
                None if feedback.reasons == Finding::Verified => {
                    feedback.reasons = Finding::Missing(step)
                }
                _ => {}
            }
            // 只沿已验证的区间前进，绝不使用未经验证的下标访问数组。
            if probe.next != next {
                feedback.operations = Finding::Incorrect(step, Issue::WrongInterval);
                if feedback.reasons == Finding::Verified {
                    feedback.reasons = Finding::Unassessable(step);
                }
                break;
            }
            lo = next.start;
            hi = next.end;
        }
        if lo != hi && feedback.operations == Finding::Verified {
            let next = solution.probes.len() + 1;
            feedback.operations = Finding::Missing(next);
            if feedback.reasons == Finding::Verified {
                feedback.reasons = Finding::Missing(next);
            }
        }
        feedback
    }
}

#[cfg(test)]
mod tests;
