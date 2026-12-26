CREATE TABLE streams (
    id INTEGER PRIMARY KEY,
    workspace INTEGER NOT NULL,
    learner INTEGER NOT NULL,
    revision INTEGER NOT NULL DEFAULT 0,
    UNIQUE (workspace, learner),
    UNIQUE (id, workspace)
) STRICT;

CREATE TABLE receipts (
    stream INTEGER NOT NULL REFERENCES streams,
    operation INTEGER NOT NULL,
    revision INTEGER NOT NULL,
    actor TEXT NOT NULL,
    intent BLOB NOT NULL,
    recorded_ms INTEGER NOT NULL,
    PRIMARY KEY (stream, operation),
    UNIQUE (stream, revision)
) STRICT;

CREATE TABLE tasks (
    workspace INTEGER NOT NULL,
    task INTEGER NOT NULL,
    version INTEGER NOT NULL,
    prompt TEXT NOT NULL,
    PRIMARY KEY (workspace, task, version)
) STRICT;

CREATE TABLE rubrics (
    workspace INTEGER NOT NULL,
    task INTEGER NOT NULL,
    version INTEGER NOT NULL,
    rubric INTEGER NOT NULL,
    expected TEXT NOT NULL,
    PRIMARY KEY (workspace, task, version, rubric),
    FOREIGN KEY (workspace, task, version) REFERENCES tasks
) STRICT;

CREATE TABLE activities (
    stream INTEGER NOT NULL REFERENCES streams,
    activity INTEGER NOT NULL,
    practice INTEGER NOT NULL CHECK (practice IN (0, 1)),
    PRIMARY KEY (stream, activity)
) STRICT;

CREATE TABLE steps (
    stream INTEGER NOT NULL,
    step INTEGER NOT NULL,
    activity INTEGER NOT NULL,
    workspace INTEGER NOT NULL,
    task INTEGER NOT NULL,
    version INTEGER NOT NULL,
    initial INTEGER NOT NULL,
    PRIMARY KEY (stream, step),
    FOREIGN KEY (stream, workspace) REFERENCES streams (id, workspace),
    FOREIGN KEY (stream, activity) REFERENCES activities,
    FOREIGN KEY (workspace, task, version, initial) REFERENCES rubrics
) STRICT;

CREATE TABLE works (
    stream INTEGER NOT NULL,
    step INTEGER NOT NULL,
    work INTEGER NOT NULL,
    author TEXT NOT NULL,
    answer TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (stream, work),
    UNIQUE (stream, step, work),
    FOREIGN KEY (stream, step) REFERENCES steps
) STRICT;

-- 事件引用不可变作品。原样提交首答时不再写第二份作品。
CREATE TABLE events (
    stream INTEGER NOT NULL,
    revision INTEGER NOT NULL,
    idx INTEGER NOT NULL,
    step INTEGER NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('open','seal','request','shown','cancel','submit','grade')),
    position INTEGER,
    help INTEGER,
    material TEXT,
    work INTEGER,
    submission INTEGER,
    assessment INTEGER,
    rubric INTEGER,
    correct INTEGER CHECK (correct IN (0, 1)),
    replaces INTEGER,
    reason TEXT,
    submitted_id INTEGER GENERATED ALWAYS AS (CASE WHEN kind='submit' THEN submission END) VIRTUAL,
    CHECK ((submission IS NOT NULL) = (kind IN ('submit','grade'))),
    CHECK ((work IS NOT NULL) = (kind IN ('seal','submit'))),
    CHECK ((help IS NOT NULL) = (kind IN ('request','shown','cancel'))),
    CHECK ((assessment IS NOT NULL) = (kind='grade')),
    CHECK (kind!='grade' OR (rubric IS NOT NULL AND correct IS NOT NULL)),
    UNIQUE (stream,step,submitted_id),
    FOREIGN KEY (stream,step,submission) REFERENCES events (stream,step,submitted_id),
    PRIMARY KEY (stream, revision, idx),
    FOREIGN KEY (stream, revision) REFERENCES receipts (stream, revision),
    FOREIGN KEY (stream, step) REFERENCES steps,
    FOREIGN KEY (stream, step, work) REFERENCES works (stream, step, work),
    UNIQUE (stream, step, position),
    UNIQUE (stream, assessment),
    UNIQUE (stream, step, assessment),
    FOREIGN KEY (stream, step, replaces) REFERENCES events (stream, step, assessment)
) STRICT;

CREATE INDEX history ON events (stream, step, revision, idx);
CREATE UNIQUE INDEX once_per_step ON events (stream, step, kind)
    WHERE kind IN ('open','seal','submit');
CREATE UNIQUE INDEX one_submission ON events (stream, submission) WHERE kind='submit';
CREATE UNIQUE INDEX one_request ON events (stream, step, help) WHERE kind='request';
CREATE UNIQUE INDEX one_resolution ON events (stream, step, help) WHERE kind IN ('shown','cancel');
CREATE UNIQUE INDEX initial_grade ON events (stream, step) WHERE kind='grade' AND replaces IS NULL;
CREATE UNIQUE INDEX one_replacement ON events (stream, replaces) WHERE replaces IS NOT NULL;
PRAGMA user_version = 1;
