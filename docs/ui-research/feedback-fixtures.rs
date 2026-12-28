//! 离线试读的有限样例。只枚举可选操作，核验交给项目内核。
use learning_core::lower_bound::{Finding, Probe, Problem, Solution};

fn visit(problem: &Problem, route: &str, steps: &mut Vec<Probe>, lo: usize, hi: usize) {
    let answer = Solution {
        probes: steps.clone(),
        index: 0,
        explanation: String::new(),
    };
    let result = problem.check(&answer);
    let status = match result.operations {
        Finding::Verified => "verified".into(),
        Finding::Missing(n) => format!("missing:{n}"),
        Finding::Incorrect(n, _) => format!("incorrect:{n}"),
        other => panic!("unexpected operation result {other:?}"),
    };
    assert_eq!(result.reasons, Finding::Missing(1));
    println!(r#""{route}":[{lo},{hi},"{status}"],"#);
    if lo == hi {
        return;
    }
    let mid = lo + (hi - lo) / 2;
    for (op, next) in [('H', lo..mid), ('L', mid + 1..hi)] {
        steps.push(Probe {
            mid,
            next: next.clone(),
            reason: None,
            explanation: String::new(),
        });
        visit(
            problem,
            &format!("{route}{op}"),
            steps,
            next.start,
            next.end,
        );
        steps.pop();
    }
}

fn main() {
    println!("const samples = [");
    for (values, target) in [
        (vec![1, 2, 3, 3, 3, 5, 7, 9], 3),
        (vec![0, 1, 3, 3, 4, 7, 8, 9], 6),
    ] {
        let problem = Problem { values, target };
        let len = problem.values.len();
        let indices: Vec<_> = (0..=len)
            .map(|index| {
                problem
                    .check(&Solution {
                        index,
                        probes: vec![],
                        explanation: String::new(),
                    })
                    .index_correct
            })
            .collect();
        println!(
            "{{values:{:?}, target:{target}, indices:{indices:?}, routes:{{",
            problem.values
        );
        visit(&problem, "", &mut Vec::new(), 0, len);
        println!("}}}},");
    }
    println!("]");
}
