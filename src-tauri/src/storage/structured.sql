-- 只扩展新工程自己的 QTFL 文件。已有纯文本转成 JSON 字符串，避免把长得像 JSON 的答案当对象解析。
ALTER TABLE tasks ADD COLUMN material TEXT NOT NULL DEFAULT '"Plain"' CHECK (json_valid(material));
ALTER TABLE events ADD COLUMN details TEXT CHECK (details IS NULL OR (kind='grade' AND json_valid(details)));
UPDATE works SET answer = json_quote(answer);
UPDATE rubrics SET expected = json_quote(expected);
PRAGMA user_version = 2;
