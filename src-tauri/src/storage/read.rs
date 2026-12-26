use crate::application::{Error, Result};
use learning_core::activity::{
    AssessmentId, Evaluation, Event, HelpOutcome, Purpose, Record, Step, StepId, SubmissionId,
    Work, WorkId,
};
use learning_core::content::{Report, Rubric, Task};
use learning_core::projection::History;
use rusqlite::{Connection, OptionalExtension, Row, params};

pub(super) fn history(db: &Connection, stream: i64, id: StepId, cutoff: u32) -> Result<History> {
    let step = db
        .query_row(
            "SELECT s.activity,a.practice,s.task,s.version,t.prompt,s.initial,r.expected,t.material
         FROM steps s JOIN activities a USING(stream,activity)
         JOIN tasks t USING(workspace,task,version)
         JOIN rubrics r USING(workspace,task,version)
         JOIN events e USING(stream,step)
         WHERE s.stream=? AND s.step=? AND r.rubric=s.initial AND e.kind='open' AND e.revision<=?",
            params![stream, id.0, cutoff],
            |row| {
                Ok(Step {
                    id,
                    activity: row.get(0)?,
                    purpose: if row.get(1)? {
                        Purpose::Practice
                    } else {
                        Purpose::Experiment
                    },
                    task: Task {
                        id: row.get(2)?,
                        version: row.get(3)?,
                        prompt: row.get(4)?,
                        material: json(row, 7)?,
                    },
                    initial: Rubric {
                        version: row.get(5)?,
                        expected: json(row, 6)?,
                    },
                })
            },
        )
        .optional()?
        .ok_or(Error::MissingStep)?;
    let mut query = db.prepare_cached(
        "SELECT e.*,c.actor,c.recorded_ms,w.author,w.answer,w.position AS work_position,r.expected
         FROM events e JOIN receipts c USING(stream,revision)
         JOIN steps s USING(stream,step)
         LEFT JOIN works w USING(stream,step,work)
         LEFT JOIN rubrics r ON (s.workspace,s.task,s.version,e.rubric)=(r.workspace,r.task,r.version,r.rubric)
         WHERE e.stream=? AND e.step=? AND e.revision<=?
         ORDER BY e.revision,e.idx"
    )?;
    let mut rows = query.query(params![stream, id.0, cutoff])?;
    let mut records = Vec::new();
    while let Some(row) = rows.next()? {
        records.push(Record {
            revision: row.get("revision")?,
            index: row.get("idx")?,
            recorded_ms: row.get("recorded_ms")?,
            actor: serde_json::from_str(&row.get::<_, String>("actor")?)?,
            event: decode(row)?,
        });
    }
    Ok(History { step, records })
}

fn json<T: serde::de::DeserializeOwned>(row: &Row<'_>, column: usize) -> rusqlite::Result<T> {
    let value: String = row.get(column)?;
    serde_json::from_str(&value).map_err(|e| {
        rusqlite::Error::FromSqlConversionFailure(column, rusqlite::types::Type::Text, Box::new(e))
    })
}

fn work(row: &Row<'_>) -> Result<Work> {
    Ok(Work {
        id: WorkId(row.get("work")?),
        author: serde_json::from_str(&row.get::<_, String>("author")?)?,
        answer: serde_json::from_str(&row.get::<_, String>("answer")?)?,
        position: row.get("work_position")?,
    })
}

fn decode(row: &Row<'_>) -> Result<Event> {
    Ok(match row.get::<_, String>("kind")?.as_str() {
        "open" => Event::Opened,
        "seal" => Event::Sealed(work(row)?),
        "request" => Event::HelpRequested {
            id: row.get("help")?,
            position: row.get("position")?,
            material: row.get("material")?,
        },
        "shown" => Event::HelpResolved {
            id: row.get("help")?,
            outcome: HelpOutcome::Shown {
                position: row.get("position")?,
            },
        },
        "cancel" => Event::HelpResolved {
            id: row.get("help")?,
            outcome: HelpOutcome::Cancelled,
        },
        "submit" => Event::Submitted {
            id: SubmissionId(row.get("submission")?),
            work: work(row)?,
        },
        "grade" => Event::Evaluated(Evaluation {
            id: AssessmentId(row.get("assessment")?),
            submission: SubmissionId(row.get("submission")?),
            rubric: Rubric {
                version: row.get("rubric")?,
                expected: serde_json::from_str(&row.get::<_, String>("expected")?)?,
            },
            report: Report {
                correct: row.get("correct")?,
                details: row
                    .get::<_, Option<String>>("details")?
                    .as_deref()
                    .map(serde_json::from_str)
                    .transpose()?,
            },
            replaces: row.get::<_, Option<u32>>("replaces")?.map(AssessmentId),
            reason: row.get("reason")?,
        }),
        _ => return Err(Error::Invalid("未知事件类型")),
    })
}
