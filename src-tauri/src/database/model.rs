use serde::{Deserialize, Serialize};
use std::collections::HashSet;

pub const SEED: &str = include_str!("../../../src/features/study/catalog.json");

#[derive(Serialize, Deserialize, Clone)]
pub struct QuestionFormat {
    #[serde(rename = "type")]
    kind: String,
    data: serde_json::Value,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Question {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub passage: Option<String>,
    #[serde(default)]
    pub difficulty: u8,
    pub id: i64,
    pub topic: String,
    pub tags: Vec<String>,
    pub text: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub options: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub answer: Option<usize>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub format: Option<QuestionFormat>,
    pub why: String,
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
pub struct BankMeta {
    pub subject: String,
    pub category: String,
    pub difficulty: u8,
    pub tags: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct Bank {
    #[serde(default)]
    pub meta: BankMeta,
    pub id: Option<i64>,
    pub name: String,
    pub description: String,
    pub question_ids: Vec<i64>,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct Catalog {
    pub questions: Vec<Question>,
    pub banks: Vec<Bank>,
}

impl Catalog {
    pub fn valid(&self) -> bool {
        let mut ids = HashSet::new();
        let mut banks = HashSet::new();
        !self.questions.is_empty()
            && self.questions.iter().all(|q| {
                (1..=9_007_199_254_740_991).contains(&q.id)
                    && ids.insert(q.id)
                    && match &q.format {
                        Some(format) => !format.kind.trim().is_empty(),
                        None => q.answer.is_some_and(|index| index < q.options.len()),
                    }
            })
            && self.banks.iter().all(|b| {
                let mut used = HashSet::new();
                b.id.is_some_and(|id| (1..=9_007_199_254_740_991).contains(&id) && banks.insert(id))
                    && !b.name.trim().is_empty()
                    && b.name.chars().count() <= 60
                    && b.description.chars().count() <= 500
                    && b.question_ids
                        .iter()
                        .all(|id| ids.contains(id) && used.insert(*id))
            })
    }
}

#[derive(Serialize, Deserialize, Default, Clone, PartialEq)]
pub struct Progress {
    #[serde(
        default,
        rename = "mistakeMarks",
        skip_serializing_if = "std::collections::BTreeMap::is_empty"
    )]
    pub mistake_marks: std::collections::BTreeMap<i64, bool>,
    pub favorites: Vec<i64>,
    pub review: Vec<i64>,
    pub attempts: Vec<Attempt>,
}

#[derive(Serialize, Deserialize, Clone, PartialEq)]
pub struct Attempt {
    id: i64,
    time: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    collect: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    correct: Option<bool>,
    #[serde(flatten)]
    answer: Answer,
}

#[derive(Serialize, Deserialize, Clone, PartialEq)]
#[serde(untagged)]
enum Answer {
    Single {
        choice: i64,
    },
    Typed {
        #[serde(rename = "type")]
        kind: String,
        response: serde_json::Value,
        #[serde(skip_serializing_if = "Option::is_none")]
        feedback: Option<String>,
    },
}

#[derive(Serialize, Deserialize)]
pub struct Document {
    pub revision: i64,
    pub body: String,
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn remote_catalog_rejects_duplicate_or_missing_references() {
        let mut c: Catalog = serde_json::from_str(SEED).unwrap();
        assert!(c.valid());
        c.banks[0].question_ids.push(1);
        assert!(!c.valid());
        c.banks[0].question_ids = vec![999999];
        assert!(!c.valid());
    }
    #[test]
    fn typed_progress_round_trip() {
        let value = serde_json::json!({"favorites":[],"review":[],"attempts":[
            {"id":1,"time":3,"choice":0,"collect":false,"correct":false},
            {"id":2,"time":4,"type":"math","response":"x=2","collect":true,"correct":true,"feedback":"满分"}
        ]});
        let progress: Progress = serde_json::from_value(value.clone()).unwrap();
        assert_eq!(serde_json::to_value(progress).unwrap(), value);
    }
    #[test]
    fn remote_progress_excludes_private_workspace_fields() {
        let value = serde_json::json!({"page":"home","favorites":[1],"review":[2],"attempts":[{"id":1,"time":3,"choice":2}],"query":"local","sessions":["local"]});
        let progress: Progress = serde_json::from_value(value).unwrap();
        let saved = serde_json::to_value(progress).unwrap();
        assert_eq!(saved.as_object().unwrap().len(), 3);
        assert_eq!(saved["favorites"][0], 1);
        assert_eq!(saved["review"][0], 2);
        assert_eq!(saved["attempts"][0]["choice"], 2);
    }
}
