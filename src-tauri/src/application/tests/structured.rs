use super::*;
use learning_core::content::Details;
use learning_core::lower_bound::{Finding, Goal, Issue, Probe, Problem, Reason, Solution};

fn search(goal: Goal) -> Step {
    Step {
        id: STEP,
        activity: 1,
        purpose: Purpose::Practice,
        task: Task {
            id: 9,
            version: 1,
            prompt: "找出第一个不小于目标的下标，若不存在则返回长度。".into(),
            material: Material::LowerBound(Problem {
                values: vec![1, 3, 3, 5],
                target: 3,
            }),
        },
        initial: Rubric {
            version: 1,
            expected: Rule::LowerBound(goal),
        },
    }
}

fn solution() -> Solution {
    Solution {
        index: 1,
        probes: vec![
            Probe {
                mid: 2,
                next: 0..2,
                reason: Some(Reason::BoundaryAtOrBeforeMid),
                explanation: "左边可能也有 3。".into(),
            },
            Probe {
                mid: 1,
                next: 0..1,
                reason: Some(Reason::BoundaryAtOrBeforeMid),
                explanation: "继续保留左侧。".into(),
            },
            Probe {
                mid: 0,
                next: 1..1,
                reason: Some(Reason::PrefixBelowTarget),
                explanation: "1 < 3".into(),
            },
        ],
        explanation: "区间为空，答案是下标 1。".into(),
    }
}

fn product(id: u32, position: u32, answer: Product) -> Work {
    Work {
        id: WorkId(id),
        position,
        answer,
        author: Author::Learner,
    }
}

fn search_submission(s: Solution) -> Command {
    Command::Submit(vec![submit(
        STEP,
        5,
        Answer::New(product(2, 4, Product::LowerBound(s))),
    )])
}

#[test]
fn mixed_batch_reopens_with_trace_explanations_and_help() {
    let file = FileDb::new("mixed");
    let mut log = file.open();
    let goal = Goal::IndexAndProof;
    append(&mut log, 0, Command::Open(search(goal)));
    let rate = StepId(11);
    let mut numeric = step(rate, Purpose::Practice);
    numeric.task.material = Material::Integer;
    numeric.initial.expected = Rule::Integer(60);
    append(&mut log, 1, Command::Open(numeric));
    let mut guess = solution();
    guess.probes.clear();
    guess.explanation = "猜的".into();
    append(
        &mut log,
        2,
        Command::Seal {
            step: STEP,
            work: product(1, 1, Product::LowerBound(guess)),
        },
    );
    append(
        &mut log,
        3,
        Command::RequestHelp {
            step: STEP,
            id: 1,
            position: 2,
            material: "Agent 提示：命中时左边会不会还有相同元素？".into(),
        },
    );
    append(&mut log, 4, shown());
    let batch = Command::Submit(vec![
        submit(rate, 4, Answer::New(product(3, 1, Product::Integer(60)))),
        submit(
            STEP,
            5,
            Answer::New(product(2, 4, Product::LowerBound(solution()))),
        ),
    ]);
    let receipt = log.execute(OperationId(6), 5, &batch).unwrap();
    drop(log);

    let mut log = file.open();
    assert_eq!(log.execute(OperationId(6), 5, &batch).unwrap(), receipt);
    let before = log.history(STEP, Some(5)).unwrap();
    assert!(before.view().unwrap().submitted.is_none());
    let history = log.history(STEP, None).unwrap();
    assert_eq!(history.step, search(goal));
    let view = history.view().unwrap();
    let first = view.sealed.unwrap();
    assert!(first.independent());
    let Some(Details::LowerBound(report)) = first.report.details else {
        panic!("缺失首答分项")
    };
    assert!(report.index_correct);
    assert_eq!(report.operations, Finding::Missing(1));
    let last = view.submitted.unwrap();
    assert_eq!(last.work.answer, Product::LowerBound(solution()));
    assert!(last.report.correct && !last.independent());
    assert_eq!(last.assistance, Assistance::Presented);
    assert_eq!(view.official_result, Some(true));
    let number = log.history(rate, None).unwrap();
    let other = number.view().unwrap().submitted.unwrap();
    assert_eq!(other.work.answer, Product::Integer(60));
    assert!(other.report.correct && other.independent());
    assert_eq!(
        history.records.last().unwrap().revision,
        number.records.last().unwrap().revision
    );
    let mut changed = solution();
    changed.probes[0].explanation = "改动过的依据".into();
    let mut changed_batch = batch;
    let Command::Submit(items) = &mut changed_batch else {
        unreachable!()
    };
    items[1].answer = Answer::New(product(2, 4, Product::LowerBound(changed)));
    assert!(matches!(
        log.execute(OperationId(6), 5, &changed_batch),
        Err(Error::OperationConflict)
    ));
}

#[test]
fn stricter_regrade_preserves_the_original_subscores() {
    let file = FileDb::new("criteria");
    let mut log = file.open();
    append(&mut log, 0, Command::Open(search(Goal::Index)));
    let mut response = solution();
    response.probes[0].reason = Some(Reason::EqualMeansFirst);
    append(&mut log, 1, search_submission(response));
    append(
        &mut log,
        2,
        Command::Regrade {
            step: STEP,
            submission: SubmissionId(5),
            replaces: AssessmentId(105),
            assessment: AssessmentId(106),
            rubric: Rubric {
                version: 2,
                expected: Rule::LowerBound(Goal::IndexAndProof),
            },
            reason: "补充验证舍弃区间的依据".into(),
        },
    );
    drop(log);
    let log = file.open();
    let before = log.history(STEP, Some(2)).unwrap();
    let after = log.history(STEP, None).unwrap();
    assert_eq!(before.records, after.records[..before.records.len()]);
    let original = before.view().unwrap();
    let revised = after.view().unwrap();
    assert_eq!(original.official_result, Some(true));
    assert_eq!(revised.official_result, Some(false));
    let report = revised.submitted.unwrap().report;
    assert_eq!(report.details, original.submitted.unwrap().report.details);
    let Some(Details::LowerBound(parts)) = report.details else {
        panic!("缺失评定分项")
    };
    assert_eq!(parts.reasons, Finding::Incorrect(1, Issue::WrongReason));
    assert_eq!(parts.operations, Finding::Verified);
    assert_eq!(
        after
            .records
            .iter()
            .filter(|r| matches!(r.event, Event::Submitted { .. }))
            .count(),
        1
    );
}

#[test]
fn materials_are_immutable_and_incompatible_inputs_cannot_be_committed() {
    let file = FileDb::new("invalid");
    let mut log = file.open();
    let original = search(Goal::Index);
    let mut other = original.clone();
    other.task.material = Material::LowerBound(Problem {
        values: vec![2, 1],
        target: 1,
    });
    assert!(matches!(
        log.execute(OperationId(1), 0, &Command::Open(other.clone())),
        Err(Error::Invalid(_))
    ));
    append(&mut log, 0, Command::Open(original));
    other.id = StepId(11);
    other.task.material = Material::LowerBound(Problem {
        values: vec![1, 3, 3, 5],
        target: 4,
    });
    for invalid in [
        Command::Open(other),
        final_answer("1"),
        Command::Seal {
            step: STEP,
            work: work(7, 1, "1"),
        },
    ] {
        assert!(matches!(
            log.execute(OperationId(2), 1, &invalid),
            Err(Error::Invalid(_))
        ));
    }
    assert_eq!(log.revision().unwrap(), 1);
}

#[test]
fn phase_one_text_remains_literal_and_receipts_are_stable() {
    let file = FileDb::new("qtfl1");
    let db = Connection::open(&file.0).unwrap();
    db.pragma_update(None, "application_id", i32::from_be_bytes(*b"QTFL"))
        .unwrap();
    db.execute_batch(include_str!("../../storage/schema.sql"))
        .unwrap();
    // 冻结第一阶段请求的序列化形式，文本碰巧长得像新作品也不能改变类型。
    let prompt = "原样回答";
    let text = r#"{"Integer":60}"#;
    let original = r#"["Learner",0,{"Open":{"id":10,"activity":1,"purpose":"Practice","task":{"id":7,"version":1,"prompt":"原样回答"},"initial":{"version":1,"expected":"{\"Integer\":60}"}}}]"#;
    let mut original_step = step(STEP, Purpose::Practice);
    original_step.task.prompt = prompt.into();
    original_step.initial.expected = Rule::Exact(text.into());
    let command = Command::Open(original_step);
    db.execute_batch(
        "INSERT INTO streams VALUES(1,1,1,2);
        INSERT INTO activities VALUES(1,1,1);
        INSERT INTO tasks VALUES(1,7,1,'原样回答');",
    )
    .unwrap();
    db.execute(
        "INSERT INTO receipts VALUES(1,1,1,?, ?,0)",
        rusqlite::params![
            r#""Learner""#,
            Sha256::digest(original.as_bytes()).as_slice()
        ],
    )
    .unwrap();
    db.execute(
        "INSERT INTO receipts VALUES(1,2,2,?,zeroblob(32),0)",
        [r#""Learner""#],
    )
    .unwrap();
    db.execute("INSERT INTO rubrics VALUES(1,7,1,1,?)", [text])
        .unwrap();
    db.execute_batch(
        "INSERT INTO steps VALUES(1,10,1,1,7,1,1);
        INSERT INTO events(stream,revision,idx,step,kind) VALUES(1,1,0,10,'open');",
    )
    .unwrap();
    db.execute(
        "INSERT INTO works VALUES(1,10,1,?,?,1)",
        rusqlite::params![r#""Learner""#, text],
    )
    .unwrap();
    db.execute_batch(
        "INSERT INTO events(stream,revision,idx,step,kind,work,position) VALUES (1,2,0,10,'seal',1,1);"
    ).unwrap();
    drop(db);
    let mut log = file.open();
    append(&mut log, 0, command);
    let sealed = log.history(STEP, None).unwrap();
    assert_eq!(
        sealed.view().unwrap().sealed.unwrap().work.answer,
        Product::Text(text.into())
    );
    append(
        &mut log,
        2,
        Command::Submit(vec![submit(STEP, 1, Answer::Sealed(WorkId(1)))]),
    );
    let history = log.history(STEP, None).unwrap();
    assert_eq!(history.view().unwrap().official_result, Some(true));
}
