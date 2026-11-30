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
    // 0 - просто проверь, 1 - не понимаю концепцию (нужен мини-пример)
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

    // Пока заглушка, в следующем патче прикрутим сюда мозги (LLM + шаблоны)
    let (mode, feedback) = if level > 0 {
        (
            "template_example".to_string(),
            format!(
                "Вижу, с {} возник затык. Давай разберем на мини-примере без спойлеров к твоей задаче!",
                payload.language
            ),
        )
    } else {
        (
            "socratic_review".to_string(),
            format!(
                "Ты круто двигаешься! В коде на {} ({} симв.) идея ясна, но давай проверим граничные случаи.",
                payload.language,
                payload.code.len()
            ),
        )
    };

    Json(AskResponse {
        mentor_name: "Himori".to_string(),
        mode,
        feedback,
    })
}