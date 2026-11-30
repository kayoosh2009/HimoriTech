mod himori;

use axum::{
    routing::{get, post},
    Json, Router,
};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;

#[derive(Deserialize)]
struct AskRequest {
    code: String,
    language: String,
    question: String,
    mentor_language: String, // e.g., "Russian", "English", "Japanese"
    api_key: Option<String>, // User's Google AI Studio key
    model: Option<String>,   // e.g., "gemini-3.8-flash"
    // 0 = Socratic review, 1+ = Adaptive mini-example
    stuck_level: Option<u8>,
}

#[derive(Serialize)]
struct AskResponse {
    mentor_name: String,
    mode: String,
    feedback: String,
}

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();

    let app = Router::new()
        .route("/health", get(health_check))
        .route("/api/v1/mentor/ask", post(ask_himori));

    let addr = SocketAddr::from(([127, 0, 0, 1], 3000));
    println!("🚀 Himori слушает на http://{}", addr);

    let listener = tokio::net::TcpListener::bind(addr).await.unwrap();
    axum::serve(listener, app).await.unwrap();
}

async fn health_check() -> &'static str {
    "Himori is awake and ready to teach! (ﾉ◕ヮ◕)ﾉ*:･ﾟ✧"
}

async fn ask_himori(Json(payload): Json<AskRequest>) -> Json<AskResponse> {
    let level = payload.stuck_level.unwrap_or(0);
    let mode = if level > 0 { "template_example" } else { "socratic_review" };

    let api_key = payload
        .api_key
        .or_else(|| std::env::var("GEMINI_API_KEY").ok())
        .unwrap_or_default();

    let feedback = if api_key.is_empty() {
        "Oops! Please provide your Google AI Studio API key in settings.".to_string()
    } else {
        let model = payload.model.as_deref().unwrap_or("gemini-3.8-flash");
        himori::ask_gemini(
            &api_key,
            model,
            &payload.code,
            &payload.language,
            &payload.question,
            &payload.mentor_language,
            level,
        )
        .await
        .unwrap_or_else(|e| format!("Himori tripped over a wire: {}", e))
    };

    Json(AskResponse {
        mentor_name: "Himori".to_string(),
        mode: mode.to_string(),
        feedback,
    })
}