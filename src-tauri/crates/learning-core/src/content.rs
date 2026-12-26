use crate::lower_bound::{Feedback, Goal, Problem, Solution};
use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Material {
    Plain,
    Integer,
    LowerBound(Problem),
}

impl Material {
    fn is_plain(&self) -> bool {
        matches!(self, Self::Plain)
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Task {
    pub id: u32,
    pub version: u32,
    pub prompt: String,
    #[serde(skip_serializing_if = "Material::is_plain")]
    pub material: Material,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Product {
    Integer(i64),
    LowerBound(Solution),
    #[serde(untagged)]
    Text(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Rule {
    Integer(i64),
    LowerBound(Goal),
    #[serde(untagged)]
    Exact(String),
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Rubric {
    pub version: u32,
    pub expected: Rule,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum Details {
    LowerBound(Feedback),
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Report {
    pub correct: bool,
    pub details: Option<Details>,
}

impl Task {
    pub fn validate(&self, rubric: &Rubric) -> Result<(), &'static str> {
        if self.prompt.trim().is_empty() {
            return Err("题面不能为空");
        }
        match (&self.material, &rubric.expected) {
            (Material::Integer, Rule::Integer(_)) => Ok(()),
            (Material::Plain, Rule::Exact(key)) if !key.trim().is_empty() => Ok(()),
            (Material::LowerBound(problem), Rule::LowerBound(_)) if problem.values.is_sorted() => {
                Ok(())
            }
            (Material::LowerBound(_), Rule::LowerBound(_)) => Err("二分查找要求非降序数组"),
            _ => Err("判据为空或与题面不匹配"),
        }
    }

    pub fn validate_product(&self, product: &Product) -> Result<(), &'static str> {
        match (&self.material, product) {
            (Material::Integer, Product::Integer(_)) => Ok(()),
            (Material::Plain, Product::Text(text)) if !text.trim().is_empty() => Ok(()),
            (Material::LowerBound(_), Product::LowerBound(_)) => Ok(()),
            _ => Err("作品为空或与题面不匹配"),
        }
    }

    pub fn assess(&self, rubric: &Rubric, product: &Product) -> Result<Report, &'static str> {
        match (&self.material, &rubric.expected, product) {
            (Material::Integer, Rule::Integer(key), Product::Integer(value)) => Ok(Report {
                correct: key == value,
                details: None,
            }),
            (Material::Plain, Rule::Exact(key), Product::Text(text)) => Ok(Report {
                correct: key.trim() == text.trim(),
                details: None,
            }),
            (
                Material::LowerBound(problem),
                Rule::LowerBound(goal),
                Product::LowerBound(solution),
            ) => {
                let feedback = problem.check(solution);
                Ok(Report {
                    correct: feedback.passes(*goal),
                    details: Some(Details::LowerBound(feedback)),
                })
            }
            _ => Err("作品、题面与判据类型不一致"),
        }
    }
}
