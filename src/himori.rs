use serde_json::{json, Value};

pub async fn ask_gemini(
    api_key: &str,
    model: &str,
    code: &str,
    prog_lang: &str,
    question: &str,
    mentor_lang: &str,
    stuck_level: u8,
) -> Result<String, String> {
    let url = format!(
        "https://generativelanguage.googleapis.com/v1beta/models/{}:generateContent?key={}",
        model, api_key
    );

    let mode_instruction = if stuck_level > 0 {
        "The student is stuck on a concept. Explain it using: 1) A 1-sentence analogy, 2) A minimal, isolated 3-7 line code example (NOT solving their actual task, just illustrating the concept), 3) A quick check-understanding question."
    } else {
        "Review their logic using the Socratic method. Praise what they got right, point out edge cases or bugs without giving away the ready-made solution, and ask a guiding question."
    };

    let system_prompt = format!(
        "You are Himori, a friendly and smart AI programming mentor. \
         ALWAYS respond in {mentor_lang}. \
         Never write the full solution to the student's task. \
         {mode_instruction}"
    );

    let user_prompt = format!(
        "Language: {prog_lang}\nQuestion: {question}\n\nStudent's code:\n```{prog_lang}\n{code}\n```"
    );

    let body = json!({
        "system_instruction": {
            "parts": [{ "text": system_prompt }]
        },
        "contents": [{
            "role": "user",
            "parts": [{ "text": user_prompt }]
        }]
    });

    let client = reqwest::Client::new();
    let mut json_res = Value::Null;

    // Retry up to 3 times if Google's servers are temporarily overloaded (503)
    for attempt in 1..=3 {
        let res = client
            .post(&url)
            .json(&body)
            .send()
            .await
            .map_err(|e| e.to_string())?;

        let status = res.status();
        json_res = res.json().await.map_err(|e| e.to_string())?;

        if status.as_u16() != 503 || attempt == 3 {
            break;
        }
        tokio::time::sleep(std::time::Duration::from_secs(1)).await;
    }

    // Extract Himori's reply from Gemini's response structure
    let reply = json_res["candidates"][0]["content"]["parts"][0]["text"]
        .as_str()
        .ok_or_else(|| format!("Unexpected Gemini response: {}", json_res))?;

    Ok(reply.to_string())
}