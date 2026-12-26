use super::*;
use learning_core::activity::{Event, Purpose};
use learning_core::assessment::Assistance;
use learning_core::content::{Material, Product, Rule, Task};
use rusqlite::Connection;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};

const LOCAL: Scope = Scope {
    workspace: 1,
    learner: 1,
};
const STEP: StepId = StepId(10);

struct FileDb(PathBuf);

impl FileDb {
    fn new(label: &str) -> Self {
        let nonce = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap()
            .as_nanos();
        Self(std::env::temp_dir().join(format!(
            "qtf-{}-{label}-{nonce}.sqlite3",
            std::process::id()
        )))
    }

    fn open(&self) -> LearningLog {
        LearningLog::open(&self.0, LOCAL, Author::Learner).unwrap()
    }
}

impl Drop for FileDb {
    fn drop(&mut self) {
        std::fs::remove_file(&self.0).unwrap();
    }
}

fn step(id: StepId, purpose: Purpose) -> Step {
    Step {
        id,
        activity: 1,
        purpose,
        task: Task {
            material: Material::Plain,
            id: 7,
            version: 1,
            prompt: "甲两小时生产60件，乙在首小时同时生产60件，整条线每小时平均生产几件？".into(),
        },
        initial: Rubric {
            version: 1,
            expected: Rule::Exact("40".into()),
        },
    }
}

fn work(id: u32, position: u32, answer: &str) -> Work {
    Work {
        id: WorkId(id),
        position,
        answer: Product::Text(answer.into()),
        author: Author::Learner,
    }
}

fn request() -> Command {
    Command::RequestHelp {
        step: STEP,
        id: 1,
        position: 2,
        material: "对齐两台机器的时间轴".into(),
    }
}

fn shown() -> Command {
    Command::ResolveHelp {
        step: STEP,
        id: 1,
        outcome: HelpOutcome::Shown { position: 3 },
    }
}

fn submit(step: StepId, id: u32, answer: Answer) -> Submission {
    Submission {
        step,
        id: SubmissionId(id),
        assessment: AssessmentId(100 + id),
        answer,
    }
}

fn final_answer(answer: &str) -> Command {
    Command::Submit(vec![submit(STEP, 5, Answer::New(work(12, 4, answer)))])
}

fn correct_key() -> Command {
    Command::Regrade {
        step: STEP,
        submission: SubmissionId(5),
        replaces: AssessmentId(105),
        assessment: AssessmentId(106),
        rubric: Rubric {
            version: 2,
            expected: Rule::Exact("60".into()),
        },
        reason: "分母应为实际历时".into(),
    }
}

fn append(log: &mut LearningLog, base: u32, command: Command) {
    let receipt = log
        .execute(OperationId(i64::from(base) + 1), base, &command)
        .unwrap();
    assert_eq!(receipt.revision, base + 1);
}

#[test]
fn average_rate_reopens_at_both_rubrics_without_repeating_the_experiment() {
    let file = FileDb::new("average");
    {
        let mut log = file.open();
        append(&mut log, 0, Command::Open(step(STEP, Purpose::Experiment)));
        append(
            &mut log,
            1,
            Command::Seal {
                step: STEP,
                work: work(11, 1, "40"),
            },
        );
        append(&mut log, 2, request());
        append(&mut log, 3, shown());
        append(&mut log, 4, final_answer("60"));
        append(&mut log, 5, correct_key());
    }
    let mut log = file.open();
    let before = log.history(STEP, Some(5)).unwrap();
    let old = before.view().unwrap();
    assert_eq!(old.rubric.version, 1);
    assert!(old.sealed.unwrap().report.correct);
    assert!(!old.submitted.unwrap().report.correct);
    let after = log.history(STEP, None).unwrap();
    assert_eq!(before.records, after.records[..before.records.len()]);
    let now = after.view().unwrap();
    assert_eq!(now.rubric.version, 2);
    let first = now.sealed.unwrap();
    assert!(first.independent());
    assert!(!first.report.correct);
    let last = now.submitted.unwrap();
    assert_eq!(last.assistance, Assistance::Presented);
    assert!(last.report.correct && !last.independent());
    assert_eq!(now.official_result, None);
    assert_eq!(
        after
            .records
            .iter()
            .filter(|r| matches!(r.event, Event::Submitted { .. }))
            .count(),
        1
    );
    let grades = after
        .records
        .iter()
        .filter_map(|r| match &r.event {
            Event::Evaluated(g) => Some(g),
            _ => None,
        })
        .collect::<Vec<_>>();
    assert_eq!(grades.len(), 2);
    assert!(!grades[0].report.correct && grades[1].report.correct);
    assert_eq!(grades[1].replaces, Some(grades[0].id));
    assert_eq!(grades[1].reason.as_deref(), Some("分母应为实际历时"));
    assert_eq!(grades[0].submission, grades[1].submission);
    assert!(matches!(
        log.history(STEP, Some(0)),
        Err(Error::MissingStep)
    ));
    assert!(matches!(
        log.execute(OperationId(7), 6, &correct_key()),
        Err(Error::Invalid(_))
    ));
    // 丢回执后，哪怕已经改判也必须返回原批次。
    let old_op = OperationId(5);
    let retry = log.execute(old_op, 4, &final_answer("60")).unwrap();
    assert_eq!(retry.revision, 5);
    assert_eq!(log.receipt(old_op).unwrap(), Some(retry));
    assert!(matches!(
        log.execute(old_op, 4, &final_answer("61")),
        Err(Error::OperationConflict)
    ));
    assert!(matches!(
        log.execute(OperationId(8), 4, &final_answer("60")),
        Err(Error::Stale(6))
    ));
    assert!(matches!(
        log.execute(OperationId(8), 6, &final_answer("60")),
        Err(Error::AlreadySubmitted)
    ));
    assert_eq!(log.revision().unwrap(), 6);
}

#[test]
fn failed_batch_rolls_back_works_events_and_receipt_but_keeps_help() {
    let file = FileDb::new("atomic");
    let mut log = file.open();
    let peer = file.open();
    let second = StepId(11);
    append(&mut log, 0, Command::Open(step(STEP, Purpose::Practice)));
    append(&mut log, 1, Command::Open(step(second, Purpose::Practice)));
    append(&mut log, 2, request());
    append(&mut log, 3, shown());
    let batch = |other| {
        Command::Submit(vec![
            submit(STEP, 1, Answer::New(work(1, 4, "60"))),
            submit(second, 2, Answer::New(work(other, 1, "40"))),
        ])
    };
    // 第二步复用第一步的作品 ID，触发真实 SQLite 唯一约束失败。
    assert!(matches!(
        log.execute(OperationId(5), 4, &batch(1)),
        Err(Error::Database(_))
    ));
    assert_eq!(peer.revision().unwrap(), 4);
    assert!(peer.receipt(OperationId(5)).unwrap().is_none());
    let history = peer.history(STEP, None).unwrap();
    assert!(history.view().unwrap().submitted.is_none());
    assert!(matches!(
        history.records.last().unwrap().event,
        Event::HelpResolved {
            outcome: HelpOutcome::Shown { .. },
            ..
        }
    ));
    append(&mut log, 4, batch(2));
    assert_eq!(peer.steps(0, 1).unwrap(), [(1, STEP)]);
    assert_eq!(peer.steps(1, 10).unwrap(), [(2, second)]);
    let first = peer.history(STEP, None).unwrap();
    let other = peer.history(second, None).unwrap();
    assert_eq!(first.view().unwrap().official_result, Some(false));
    assert_eq!(other.view().unwrap().official_result, Some(true));
    assert_eq!(other.records.last().unwrap().index, 3);
    assert_eq!(other.records.last().unwrap().revision, 5);
    assert!(
        peer.history(second, Some(4))
            .unwrap()
            .view()
            .unwrap()
            .submitted
            .is_none()
    );
    let check = Connection::open(&file.0).unwrap();
    assert_eq!(
        check
            .query_row("SELECT count(*) FROM pragma_foreign_key_check", [], |r| r
                .get::<_, u32>(
                0
            ))
            .unwrap(),
        0
    );
}

#[test]
fn late_confirmation_preserves_unknown_at_old_cutoff() {
    let file = FileDb::new("late");
    let mut log = file.open();
    append(&mut log, 0, Command::Open(step(STEP, Purpose::Practice)));
    append(&mut log, 1, request());
    append(&mut log, 2, final_answer("60"));
    drop(log);
    let mut log = file.open();
    append(&mut log, 3, shown());
    let old = log.history(STEP, Some(3)).unwrap();
    let before = old.view().unwrap().submitted.unwrap();
    assert_eq!(before.assistance, Assistance::Unknown);
    assert!(!before.independent());
    let now = log.history(STEP, None).unwrap();
    assert_eq!(
        now.view().unwrap().submitted.unwrap().assistance,
        Assistance::Presented
    );
    assert!(matches!(
        log.execute(OperationId(5), 4, &shown()),
        Err(Error::Invalid(_))
    ));
    append(&mut log, 4, correct_key());
    assert_eq!(
        log.history(STEP, None)
            .unwrap()
            .view()
            .unwrap()
            .official_result,
        Some(true)
    );
}

#[test]
fn cancelled_help_and_unchanged_answer_reuse_the_original_work() {
    let file = FileDb::new("reuse");
    let mut log = file.open();
    append(&mut log, 0, Command::Open(step(STEP, Purpose::Practice)));
    append(&mut log, 1, request());
    append(
        &mut log,
        2,
        Command::ResolveHelp {
            step: STEP,
            id: 1,
            outcome: HelpOutcome::Cancelled,
        },
    );
    append(
        &mut log,
        3,
        Command::Seal {
            step: STEP,
            work: work(9, 4, "40"),
        },
    );
    append(
        &mut log,
        4,
        Command::Submit(vec![submit(STEP, 1, Answer::Sealed(WorkId(9)))]),
    );
    let history = log.history(STEP, None).unwrap();
    let view = history.view().unwrap();
    assert_eq!(view.sealed, view.submitted);
    assert!(view.submitted.unwrap().independent());
}

#[test]
fn scopes_share_immutable_content_but_not_personal_history() {
    let file = FileDb::new("scopes");
    let mut log = file.open();
    append(&mut log, 0, Command::Open(step(STEP, Purpose::Experiment)));
    let other = Scope {
        learner: 2,
        ..LOCAL
    };
    let mut peer = LearningLog::open(&file.0, other, Author::Learner).unwrap();
    assert!(matches!(peer.history(STEP, None), Err(Error::MissingStep)));
    let mut changed = step(STEP, Purpose::Experiment);
    changed.initial.expected = Rule::Exact("60".into());
    assert!(matches!(
        peer.execute(OperationId(1), 0, &Command::Open(changed.clone())),
        Err(Error::Invalid(_))
    ));
    append(&mut peer, 0, Command::Open(step(STEP, Purpose::Practice)));
    append(&mut peer, 1, final_answer("40"));
    assert_eq!(log.revision().unwrap(), 1);
    let mut separate = LearningLog::open(
        &file.0,
        Scope {
            workspace: 2,
            ..LOCAL
        },
        Author::Learner,
    )
    .unwrap();
    append(&mut separate, 0, Command::Open(changed));
    let mut agent = LearningLog::open(&file.0, LOCAL, Author::Agent).unwrap();
    assert!(agent.receipt(OperationId(1)).unwrap().is_none());
    assert!(matches!(
        agent.execute(OperationId(2), 1, &final_answer("40")),
        Err(Error::Invalid(_))
    ));
    let mut generated = work(2, 1, "40");
    generated.author = Author::Agent;
    append(
        &mut agent,
        1,
        Command::Submit(vec![submit(STEP, 1, Answer::New(generated))]),
    );
    let history = log.history(STEP, None).unwrap();
    assert!(!history.view().unwrap().submitted.unwrap().independent());
    assert_eq!(history.records.last().unwrap().actor, Author::Agent);
}

#[test]
fn locked_writer_is_retryable() {
    let file = FileDb::new("busy");
    let mut log = file.open();
    let lock = Connection::open(&file.0).unwrap();
    lock.execute_batch("BEGIN IMMEDIATE").unwrap();
    let command = Command::Open(step(STEP, Purpose::Practice));
    assert!(matches!(
        log.execute(OperationId(1), 0, &command),
        Err(Error::Busy)
    ));
    lock.execute_batch("ROLLBACK").unwrap();
    append(&mut log, 0, command);
}

#[test]
fn foreign_database_is_not_adopted() {
    let file = FileDb::new("foreign");
    let other = Connection::open(&file.0).unwrap();
    other
        .execute_batch("CREATE TABLE unrelated(value TEXT)")
        .unwrap();
    assert!(matches!(
        LearningLog::open(&file.0, LOCAL, Author::Learner),
        Err(Error::Invalid(_))
    ));
    assert_eq!(
        other
            .query_row(
                "SELECT count(*) FROM sqlite_schema WHERE type='table'",
                [],
                |r| r.get::<_, u32>(0)
            )
            .unwrap(),
        1
    );
}

mod structured;
