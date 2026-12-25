CREATE TABLE questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT CHECK (id > 0),
    topic TEXT NOT NULL,
    passage TEXT,
    difficulty INTEGER NOT NULL DEFAULT 0 CHECK (difficulty BETWEEN 0 AND 3),
    tags TEXT NOT NULL DEFAULT '[]' CHECK (json_valid(tags) AND json_type(tags) = 'array'),
    text TEXT NOT NULL,
    options TEXT NOT NULL CHECK (json_valid(options)),
    answer INTEGER NOT NULL,
    explanation TEXT NOT NULL,
    format TEXT CHECK (format IS NULL OR json_valid(format))
);

CREATE TABLE question_banks (
    meta TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(meta)),
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL CHECK (length(trim(name)) > 0),
    description TEXT NOT NULL
);

CREATE TABLE bank_questions (
    bank_id INTEGER NOT NULL REFERENCES question_banks(id) ON DELETE CASCADE,
    question_id INTEGER NOT NULL REFERENCES questions(id) ON DELETE RESTRICT,
    position INTEGER NOT NULL CHECK (position >= 0),
    PRIMARY KEY (bank_id, question_id),
    UNIQUE (bank_id, position)
);

CREATE INDEX bank_questions_by_question ON bank_questions(question_id);
