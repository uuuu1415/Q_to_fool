mod read;
mod write;
pub(crate) use write::Batch;

use crate::application::{Error, OperationId, Receipt, Result, Scope};
use learning_core::activity::StepId;
use learning_core::assessment::Author;
use learning_core::projection::History;
use rusqlite::{Connection, ErrorCode, OptionalExtension, TransactionBehavior, params};
use std::path::Path;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

impl From<rusqlite::Error> for Error {
    fn from(err: rusqlite::Error) -> Self {
        match err.sqlite_error_code() {
            Some(ErrorCode::DatabaseBusy | ErrorCode::DatabaseLocked) => Self::Busy,
            _ => Self::Database(err),
        }
    }
}

pub(crate) struct Database {
    conn: Connection,
    stream: i64,
    workspace: u32,
}

impl Database {
    pub fn open(path: &Path, scope: Scope) -> Result<Self> {
        let mut conn = Connection::open(path)?;
        conn.busy_timeout(Duration::ZERO)?;
        conn.pragma_update(None, "foreign_keys", true)?;
        let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
        const APP_ID: i32 = i32::from_be_bytes(*b"QTFL");
        let owner: i32 = tx.pragma_query_value(None, "application_id", |r| r.get(0))?;
        let version: i32 = tx.pragma_query_value(None, "user_version", |r| r.get(0))?;
        match (owner, version) {
            (0, 0) => {
                let occupied: bool = tx.query_row(
                    "SELECT EXISTS(SELECT 1 FROM sqlite_schema WHERE name NOT GLOB 'sqlite_*')",
                    [],
                    |r| r.get(0),
                )?;
                if occupied {
                    return Err(Error::Invalid("只能在空库中初始化学习记录"));
                }
                tx.pragma_update(None, "application_id", APP_ID)?;
                tx.execute_batch(include_str!("schema.sql"))?;
            }
            (APP_ID, 1 | 2) => (),
            _ => return Err(Error::Invalid("不支持的学习库版本")),
        }
        if version < 2 {
            tx.execute_batch(include_str!("structured.sql"))?;
        }
        let key = [scope.workspace, scope.learner];
        tx.execute(
            "INSERT INTO streams(workspace,learner) VALUES (?,?) ON CONFLICT DO NOTHING",
            key,
        )?;
        let stream = tx.query_row(
            "SELECT id FROM streams WHERE workspace=? AND learner=?",
            key,
            |r| r.get(0),
        )?;
        tx.commit()?;
        Ok(Self {
            conn,
            stream,
            workspace: scope.workspace,
        })
    }

    pub fn revision(&self) -> Result<u32> {
        head(&self.conn, self.stream)
    }

    pub fn receipt(&self, operation: OperationId, actor: Author) -> Result<Option<Receipt>> {
        Ok(self
            .conn
            .query_row(
                "SELECT revision FROM receipts WHERE stream=? AND operation=? AND actor=?",
                params![self.stream, operation.0, serde_json::to_string(&actor)?],
                |r| {
                    Ok(Receipt {
                        operation,
                        revision: r.get(0)?,
                    })
                },
            )
            .optional()?)
    }

    pub fn steps(&self, after: u32, limit: u32) -> Result<Vec<(u32, StepId)>> {
        let mut query = self.conn.prepare_cached(
            "SELECT revision,step FROM events WHERE stream=? AND kind='open' AND revision>?
             ORDER BY revision LIMIT ?",
        )?;
        let rows = query.query_map(params![self.stream, after, limit], |r| {
            Ok((r.get(0)?, StepId(r.get(1)?)))
        })?;
        Ok(rows.collect::<std::result::Result<_, _>>()?)
    }

    pub fn history(&self, step: StepId, through: Option<u32>) -> Result<History> {
        // 所有事实只追加。读取流头后，即使有新提交也不会混入本次查询。
        let latest = self.revision()?;
        let cutoff = through.unwrap_or(latest);
        if cutoff > latest {
            return Err(Error::Invalid("查询版本尚不存在"));
        }
        read::history(&self.conn, self.stream, step, cutoff)
    }

    pub fn commit(
        &mut self,
        operation: OperationId,
        base: u32,
        actor: Author,
        intent: &[u8],
        apply: impl FnOnce(Batch<'_>) -> Result<()>,
    ) -> Result<Receipt> {
        let stream = self.stream;
        let tx = self
            .conn
            .transaction_with_behavior(TransactionBehavior::Immediate)?;
        // 必须先查回执。重试时流头可能已被后续操作推进。
        let previous = tx
            .query_row(
                "SELECT revision,intent FROM receipts WHERE stream=? AND operation=?",
                [stream, operation.0],
                |r| Ok((r.get(0)?, r.get::<_, Vec<u8>>(1)?)),
            )
            .optional()?;
        if let Some((revision, stored)) = previous {
            if stored != intent {
                return Err(Error::OperationConflict);
            }
            return Ok(Receipt {
                operation,
                revision,
            });
        }
        let current = head(&tx, stream)?;
        if base != current {
            return Err(Error::Stale(current));
        }
        let revision = base.checked_add(1).ok_or(Error::Invalid("版本溢出"))?;
        let now = SystemTime::now().duration_since(UNIX_EPOCH)?.as_millis() as i64;
        tx.execute("INSERT INTO receipts(stream,operation,revision,actor,intent,recorded_ms) VALUES (?,?,?,?,?,?)",
            params![stream,operation.0,revision,serde_json::to_string(&actor)?,intent,now])?;
        apply(Batch::new(&tx, self.workspace, stream, revision))?;
        tx.execute(
            "UPDATE streams SET revision=? WHERE id=?",
            params![revision, stream],
        )?;
        tx.commit()?;
        Ok(Receipt {
            operation,
            revision,
        })
    }
}

fn head(conn: &Connection, stream: i64) -> Result<u32> {
    Ok(
        conn.query_row("SELECT revision FROM streams WHERE id=?", [stream], |r| {
            r.get(0)
        })?,
    )
}
