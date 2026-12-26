//! 描述一份已封存作品的证据条件，与评分结果分开。

#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub enum Author {
    Learner,
    Agent,
    Plugin,
    Unknown,
}

/// 只描述该作品封存前、当前目标相关的帮助。
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Assistance {
    NoneObserved,
    Presented,
    Unknown,
}

/// 仅判断系统内的记录能否支持独立作答，不能排除设备外的帮助。
pub fn supports_independent_attempt(author: Author, assistance: Assistance) -> bool {
    author == Author::Learner && assistance == Assistance::NoneObserved
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn help_between_answers_only_affects_the_later_work() {
        assert!(supports_independent_attempt(
            Author::Learner,
            Assistance::NoneObserved
        ));
        assert!(!supports_independent_attempt(
            Author::Learner,
            Assistance::Presented
        ));
        assert!(!supports_independent_attempt(
            Author::Learner,
            Assistance::Unknown
        ));
    }

    #[test]
    fn delegation_does_not_count_as_independent_work() {
        for author in [Author::Agent, Author::Plugin, Author::Unknown] {
            assert!(!supports_independent_attempt(
                author,
                Assistance::NoneObserved
            ));
        }
    }
}
