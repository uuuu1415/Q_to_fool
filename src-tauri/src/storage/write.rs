use super::read;
use crate::application::{Error, Result};
use learning_core::activity::{Evaluation, HelpOutcome, Purpose, Step, StepId, Work};
use learning_core::content::{Rubric, Task};
use learning_core::projection::History;
use rusqlite::{Transaction, params};

pub(crate) struct Batch<'a> {
    tx: &'a Transaction<'a>,
    workspace: u32,
    stream: i64,
    revision: u32,
}

impl<'a> Batch<'a> {
    pub(super) fn new(tx: &'a Transaction<'a>, workspace: u32, stream: i64, revision: u32) -> Self {
        Self {
            tx,
            workspace,
            stream,
            revision,
        }
    }

    pub fn load(&self, step: StepId) -> Result<History> {
        read::history(self.tx, self.stream, step, self.revision)
    }

    pub fn seal(&self, step: StepId, work: &Work) -> Result<()> {
        self.work(step, work)?;
        self.tx.execute(
            "INSERT INTO events(stream,revision,idx,step,kind,work,position)
             VALUES (?,?,0,?,'seal',?,?)",
            params![self.stream, self.revision, step.0, work.id.0, work.position],
        )?;
        Ok(())
    }

    pub fn request(&self, step: StepId, id: u32, position: u32, material: &str) -> Result<()> {
        self.tx.execute(
            "INSERT INTO events(stream,revision,idx,step,kind,help,position,material)
             VALUES (?,?,0,?,'request',?,?,?)",
            params![self.stream, self.revision, step.0, id, position, material],
        )?;
        Ok(())
    }

    pub fn resolve(&self, step: StepId, id: u32, outcome: HelpOutcome) -> Result<()> {
        let (kind, position) = match outcome {
            HelpOutcome::Shown { position } => ("shown", Some(position)),
            HelpOutcome::Cancelled => ("cancel", None),
        };
        self.tx.execute(
            "INSERT INTO events(stream,revision,idx,step,kind,help,position)
             VALUES (?,?,0,?,?,?,?)",
            params![self.stream, self.revision, step.0, kind, id, position],
        )?;
        Ok(())
    }

    pub fn submit(
        &self,
        step: StepId,
        idx: usize,
        work: &Work,
        reuse: bool,
        grade: &Evaluation,
    ) -> Result<()> {
        if !reuse {
            self.work(step, work)?;
        }
        self.tx.execute(
            "INSERT INTO events(stream,revision,idx,step,kind,work,submission,position)
             VALUES (?,?,?,?,'submit',?,?,?)",
            params![
                self.stream,
                self.revision,
                idx,
                step.0,
                work.id.0,
                grade.submission.0,
                (!reuse).then_some(work.position)
            ],
        )?;
        self.grade(step, idx + 1, grade)
    }
    pub fn open(&self, step: &Step) -> Result<()> {
        let task = &step.task;
        let key = [self.workspace, task.id, task.version];
        let material = serde_json::to_string(&task.material)?;
        self.tx.execute(
            "INSERT INTO tasks(workspace,task,version,prompt,material) VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
            params![self.workspace, task.id, task.version, task.prompt, material],
        )?;
        let (prompt, original): (String, String) = self.tx.query_row(
            "SELECT prompt,material FROM tasks WHERE workspace=? AND task=? AND version=?",
            key,
            |r| Ok((r.get(0)?, r.get(1)?)),
        )?;
        if prompt != task.prompt || original != material {
            return Err(Error::Invalid("同一题面版本不能改写"));
        }
        self.rubric(task, &step.initial)?;
        let practice = step.purpose == Purpose::Practice;
        self.tx.execute(
            "INSERT INTO activities VALUES (?,?,?) ON CONFLICT DO NOTHING",
            params![self.stream, step.activity, practice],
        )?;
        let original: bool = self.tx.query_row(
            "SELECT practice FROM activities WHERE stream=? AND activity=?",
            params![self.stream, step.activity],
            |r| r.get(0),
        )?;
        if original != practice {
            return Err(Error::Invalid("活动用途不能更换"));
        }
        self.tx.execute("INSERT INTO steps(stream,step,activity,workspace,task,version,initial) VALUES (?,?,?,?,?,?,?)",
            params![self.stream,step.id.0,step.activity,self.workspace,task.id,task.version,step.initial.version])?;
        self.tx.execute(
            "INSERT INTO events(stream,revision,idx,step,kind) VALUES (?,?,0,?,'open')",
            params![self.stream, self.revision, step.id.0],
        )?;
        Ok(())
    }

    pub fn rubric(&self, task: &Task, rubric: &Rubric) -> Result<()> {
        let expected = serde_json::to_string(&rubric.expected)?;
        self.tx.execute(
            "INSERT INTO rubrics VALUES (?,?,?,?,?) ON CONFLICT DO NOTHING",
            params![
                self.workspace,
                task.id,
                task.version,
                rubric.version,
                expected
            ],
        )?;
        let original: String = self.tx.query_row(
            "SELECT expected FROM rubrics WHERE workspace=? AND task=? AND version=? AND rubric=?",
            [self.workspace, task.id, task.version, rubric.version],
            |r| r.get(0),
        )?;
        if original != expected {
            return Err(Error::Invalid("同一判据版本不能改写"));
        }
        Ok(())
    }

    fn work(&self, step: StepId, work: &Work) -> Result<()> {
        self.tx.execute(
            "INSERT INTO works(stream,step,work,author,answer,position) VALUES (?,?,?,?,?,?)",
            params![
                self.stream,
                step.0,
                work.id.0,
                serde_json::to_string(&work.author)?,
                serde_json::to_string(&work.answer)?,
                work.position
            ],
        )?;
        Ok(())
    }

    pub fn grade(&self, step: StepId, idx: usize, eval: &Evaluation) -> Result<()> {
        let details = eval
            .report
            .details
            .as_ref()
            .map(serde_json::to_string)
            .transpose()?;
        self.tx.execute(
            "INSERT INTO events(stream,revision,idx,step,kind,submission,assessment,rubric,correct,replaces,reason,details)
             VALUES (?,?,?,?,'grade',?,?,?,?,?,?,?)",
            params![self.stream,self.revision,idx,step.0,eval.submission.0,eval.id.0,eval.rubric.version,
                    eval.report.correct,eval.replaces.map(|id|id.0),eval.reason,details],
        )?;
        Ok(())
    }
}
