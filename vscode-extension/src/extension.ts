import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
    const provider = new HimoriChatProvider();
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('himori.chatView', provider)
    );
}

class HimoriChatProvider implements vscode.WebviewViewProvider {
    resolveWebviewView(webviewView: vscode.WebviewView) {
        webviewView.webview.options = { enableScripts: true };
        webviewView.webview.html = this.getHtml();

        webviewView.webview.onDidReceiveMessage(async (msg) => {
            if (msg.type !== 'ask') return;

            const editor = vscode.window.activeTextEditor;
            const code = editor
                ? editor.document.getText(editor.selection.isEmpty ? undefined : editor.selection)
                : '';
            const language = editor ? editor.document.languageId : 'text';

            const config = vscode.workspace.getConfiguration('himori');
            const apiKey = config.get<string>('apiKey') || '';
            const mentorLanguage = config.get<string>('mentorLanguage') || 'Russian';

            try {
                const res = await fetch('http://127.0.0.1:3000/api/v1/mentor/ask', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        code,
                        language,
                        question: msg.text,
                        mentor_language: mentorLanguage,
                        api_key: apiKey,
                        stuck_level: msg.stuck ? 1 : 0
                    })
                });
                const data: any = await res.json();
                webviewView.webview.postMessage({ type: 'reply', text: data.feedback });
            } catch (err: any) {
                webviewView.webview.postMessage({
                    type: 'reply',
                    text: `Cannot reach Himori Core (is cargo run active?): ${err.message}`
                });
            }
        });
    }

    private getHtml(): string {
        return `<!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: var(--vscode-font-family); padding: 10px; color: var(--vscode-foreground); }
                #chat { height: 70vh; overflow-y: auto; margin-bottom: 10px; display: flex; flex-direction: column; gap: 8px; }
                .msg { padding: 8px; border-radius: 6px; white-space: pre-wrap; font-size: 13px; }
                .user { background: var(--vscode-button-background); color: var(--vscode-button-foreground); align-self: flex-end; }
                .himori { background: var(--vscode-editor-inactiveSelectionBackground); align-self: flex-start; }
                textarea { width: 100%; box-sizing: border-box; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border); padding: 6px; }
                .controls { display: flex; justify-content: space-between; align-items: center; margin-top: 6px; }
                button { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 6px 12px; cursor: pointer; }
            </style>
        </head>
        <body>
            <div id="chat">
                <div class="msg himori">Привет! Я Himori (ﾉ◕ヮ◕)ﾉ*:･ﾟ✧ Открой любой файл или выдели код и спроси меня!</div>
            </div>
            <textarea id="input" rows="3" placeholder="Спроси Himori..."></textarea>
            <div class="controls">
                <label style="font-size: 12px;"><input type="checkbox" id="stuck"> Не понимаю тему (дай мини-пример)</label>
                <button onclick="send()">Отправить</button>
            </div>
            <script>
                const vscode = acquireVsCodeApi();
                const chat = document.getElementById('chat');

                function send() {
                    const input = document.getElementById('input');
                    const stuck = document.getElementById('stuck').checked;
                    const text = input.value.trim();
                    if (!text) return;

                    addMsg(text, 'user');
                    input.value = '';
                    vscode.postMessage({ type: 'ask', text, stuck });
                }

                window.addEventListener('message', event => {
                    if (event.data.type === 'reply') addMsg(event.data.text, 'himori');
                });

                function addMsg(text, cls) {
                    const div = document.createElement('div');
                    div.className = 'msg ' + cls;
                    div.textContent = text;
                    chat.appendChild(div);
                    chat.scrollTop = chat.scrollHeight;
                }
            </script>
        </body>
        </html>`;
    }
}