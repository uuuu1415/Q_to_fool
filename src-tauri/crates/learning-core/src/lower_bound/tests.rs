use super::*;
use Reason::{BoundaryAtOrBeforeMid as Before, PrefixBelowTarget as After};

fn problem(target: i64) -> Problem {
    Problem {
        values: vec![1, 3, 3, 5],
        target,
    }
}

fn probe(mid: usize, next: Range<usize>, reason: Reason) -> Probe {
    Probe {
        mid,
        next,
        reason: Some(reason),
        explanation: String::new(),
    }
}

fn answer(index: usize, probes: Vec<Probe>) -> Solution {
    Solution {
        index,
        probes,
        explanation: String::new(),
    }
}

fn duplicate() -> Solution {
    answer(
        1,
        vec![
            probe(2, 0..2, Before),
            probe(1, 0..1, Before),
            probe(0, 1..1, After),
        ],
    )
}

#[test]
fn repeated_values_allow_both_middle_choices() {
    for solution in [
        duplicate(),
        answer(1, vec![probe(1, 0..1, Before), probe(0, 1..1, After)]),
    ] {
        assert!(problem(3).check(&solution).passes(Goal::IndexAndProof));
    }
}

#[test]
fn insertion_points_include_both_ends_and_empty_input() {
    let before = answer(
        0,
        vec![
            probe(2, 0..2, Before),
            probe(1, 0..1, Before),
            probe(0, 0..0, Before),
        ],
    );
    let after = answer(4, vec![probe(2, 3..4, After), probe(3, 4..4, After)]);
    assert!(problem(0).check(&before).passes(Goal::IndexAndProof));
    assert!(problem(6).check(&after).passes(Goal::IndexAndProof));
    let empty = Problem {
        values: vec![],
        target: 3,
    }
    .check(&answer(0, vec![]));
    assert!(empty.passes(Goal::IndexAndProof));
    assert_eq!(empty.reasons, Finding::NotRequired);
}

#[test]
fn result_operation_and_reason_can_disagree() {
    let mut solution = duplicate();
    solution.index = 2;
    let report = problem(3).check(&solution);
    assert!(!report.index_correct);
    assert_eq!(report.operations, Finding::Verified);
    solution.index = 1;
    solution.probes[0].reason = Some(Reason::EqualMeansFirst);
    let report = problem(3).check(&solution);
    assert!(report.passes(Goal::Index));
    assert!(!report.passes(Goal::IndexAndProof));
    assert_eq!(report.operations, Finding::Verified);
    assert_eq!(report.reasons, Finding::Incorrect(1, Issue::WrongReason));
    solution.probes[0].reason = None;
    solution.probes[0].explanation = "因为有序".into();
    assert_eq!(problem(3).check(&solution).reasons, Finding::Missing(1));
}

#[test]
fn guessed_or_partial_answer_cannot_prove_the_procedure() {
    let guess = problem(3).check(&answer(1, vec![]));
    assert!(guess.passes(Goal::Index));
    assert_eq!(guess.operations, Finding::Missing(1));
    assert_eq!(guess.reasons, Finding::Missing(1));
    let mut solution = duplicate();
    solution.probes.truncate(1);
    assert_eq!(problem(3).check(&solution).operations, Finding::Missing(2));
    solution.probes[0].next = 0..1;
    assert_eq!(
        problem(3).check(&solution).operations,
        Finding::Incorrect(1, Issue::WrongInterval)
    );
}

#[test]
fn rejects_invalid_indices_and_trailing_operations_without_indexing_them() {
    let mut solution = duplicate();
    solution.probes.push(probe(usize::MAX, 0..0, After));
    assert_eq!(
        problem(3).check(&solution).operations,
        Finding::Incorrect(4, Issue::AfterTermination)
    );
    solution.probes[1].mid = usize::MAX;
    assert_eq!(
        problem(3).check(&solution).operations,
        Finding::Incorrect(2, Issue::InvalidMidpoint)
    );
}

#[test]
fn all_short_sorted_arrays_match_linear_search() {
    // 非降序的 -1、0、1 序列，包含重复、全等、空数组。对照答案用线性检索。
    for n in 0..=8 {
        for a in 0..=n {
            for b in a..=n {
                let values: Vec<_> = (0..n)
                    .map(|i| {
                        if i < a {
                            -1
                        } else if i < b {
                            0
                        } else {
                            1
                        }
                    })
                    .collect();
                for target in -2..=2 {
                    let index = values.iter().position(|x| *x >= target).unwrap_or(n);
                    let problem = Problem {
                        values: values.clone(),
                        target,
                    };
                    let mut trace = answer(index, vec![]);
                    let mut range = 0..n;
                    while !range.is_empty() {
                        let mid = (range.start + range.end) / 2;
                        let reason = if mid < index {
                            range.start = mid + 1;
                            After
                        } else {
                            range.end = mid;
                            Before
                        };
                        trace.probes.push(probe(mid, range.clone(), reason));
                    }
                    assert!(problem.check(&trace).passes(Goal::IndexAndProof));
                }
            }
        }
    }
}
