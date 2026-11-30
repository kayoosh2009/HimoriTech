import * as vscode from 'vscode';
import * as fs from 'fs';
import * as path from 'path';

interface ChatMessage {
    role: 'user' | 'himori';
    text: string;
}

export function activate(context: vscode.ExtensionContext) {
    const provider = new HimoriChatProvider(context);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('himori.chatView', provider)
    );
}

class HimoriChatProvider implements vscode.WebviewViewProvider {
    private historyPath: string;

    constructor(private readonly context: vscode.ExtensionContext) {
        const storageDir = context.globalStorageUri.fsPath;
        if (!fs.existsSync(storageDir)) {
            fs.mkdirSync(storageDir, { recursive: true });
        }
        this.historyPath = path.join(storageDir, 'chat_history.json');
    }

    private loadHistory(): ChatMessage[] {
        if (fs.existsSync(this.historyPath)) {
            try {
                return JSON.parse(fs.readFileSync(this.historyPath, 'utf8'));
            } catch {
                return [];
            }
        }
        return [];
    }

    private saveHistory(history: ChatMessage[]) {
        fs.writeFileSync(this.historyPath, JSON.stringify(history, null, 2), 'utf8');
    }

    resolveWebviewView(webviewView: vscode.WebviewView) {
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'media')]
        };
        webviewView.webview.html = this.getHtml(webviewView.webview);

        webviewView.webview.onDidReceiveMessage(async (msg) => {
            if (msg.type === 'ready') {
                webviewView.webview.postMessage({
                    type: 'init',
                    history: this.loadHistory(),
                    settings: {
                        apiKey: this.context.globalState.get<string>('apiKey', ''),
                        mentorLanguage: this.context.globalState.get<string>('mentorLanguage', 'Russian'),
                        model: this.context.globalState.get<string>('model', 'gemini-3.8-flash')
                    }
                });
                return;
            }

            if (msg.type === 'saveSettings') {
                await this.context.globalState.update('apiKey', msg.apiKey);
                await this.context.globalState.update('mentorLanguage', msg.mentorLanguage);
                return;
            }

            if (msg.type === 'ask') {
                await this.context.globalState.update('model', msg.model);

                const history = this.loadHistory();
                history.push({ role: 'user', text: msg.text });
                this.saveHistory(history);

                const editor = vscode.window.activeTextEditor;
                const code = editor
                    ? editor.document.getText(editor.selection.isEmpty ? undefined : editor.selection)
                    : '';
                const language = editor ? editor.document.languageId : 'text';

                const apiKey = this.context.globalState.get<string>('apiKey', '');
                const mentorLanguage = this.context.globalState.get<string>('mentorLanguage', 'Russian');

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
                            model: msg.model,
                            stuck_level: msg.stuck ? 1 : 0
                        })
                    });
                    const data: any = await res.json();
                    history.push({ role: 'himori', text: data.feedback });
                    this.saveHistory(history);
                    webviewView.webview.postMessage({ type: 'reply', text: data.feedback });
                } catch (err: any) {
                    const errText = `Cannot reach Himori Core (is cargo run active?): ${err.message}`;
                    webviewView.webview.postMessage({ type: 'reply', text: errText });
                }
            }
        });
    }

    private getHtml(webview: vscode.Webview): string {
        const logoUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'logo.png'));
        const settingUri = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'media', 'setting.png'));

        return `<!DOCTYPE html>
        <html>
        <head>
            <style>
                * { box-sizing: border-box; }
                body { font-family: var(--vscode-font-family); margin: 0; padding: 10px; color: var(--vscode-foreground); display: flex; flex-direction: column; height: 100vh; }
                .header { display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; border-bottom: 1px solid var(--vscode-panel-border); }
                .brand { display: flex; align-items: center; gap: 8px; font-weight: bold; }
                .brand img { width: 22px; height: 22px; border-radius: 4px; }
                .icon-btn { background: none; border: none; cursor: pointer; padding: 4px; display: flex; align-items: center; }
                .icon-btn img { width: 18px; height: 18px; }
                #settingsModal { display: none; background: var(--vscode-editor-background); border: 1px solid var(--vscode-panel-border); padding: 10px; border-radius: 6px; margin-top: 8px; flex-direction: column; gap: 8px; }
                #settingsModal input { width: 100%; padding: 5px; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border); }
                #chat { flex: 1; overflow-y: auto; padding: 10px 0; display: flex; flex-direction: column; gap: 8px; }
                .msg { padding: 8px 10px; border-radius: 6px; white-space: pre-wrap; font-size: 13px; max-width: 90%; }
                .user { background: var(--vscode-button-background); color: var(--vscode-button-foreground); align-self: flex-end; }
                .himori { background: var(--vscode-editor-inactiveSelectionBackground); align-self: flex-start; }
                .input-area { border-top: 1px solid var(--vscode-panel-border); padding-top: 8px; display: flex; flex-direction: column; gap: 6px; }
                textarea { width: 100%; background: var(--vscode-input-background); color: var(--vscode-input-foreground); border: 1px solid var(--vscode-input-border); padding: 6px; resize: none; border-radius: 4px; }
                .controls { display: flex; justify-content: space-between; align-items: center; gap: 6px; }
                select { background: var(--vscode-dropdown-background); color: var(--vscode-dropdown-foreground); border: 1px solid var(--vscode-dropdown-border); padding: 4px; border-radius: 4px; font-size: 12px; }
                button.primary { background: var(--vscode-button-background); color: var(--vscode-button-foreground); border: none; padding: 5px 12px; cursor: pointer; border-radius: 4px; }
            </style>
        </head>
        <body>
            <div class="header">
                <div class="brand">
                    <img src="${logoUri}" alt="Himori" />
                    <span>Himori</span>
                </div>
                <button class="icon-btn" onclick="toggleSettings()" title="Settings">
                    <img src="${settingUri}" alt="Settings" />
                </button>
            </div>

            <div id="settingsModal">
                <label style="font-size:12px;">Language:</label>
                <input id="langInput" type="text" placeholder="Russian / English" />
                <label style="font-size:12px;">Gemini API Key:</label>
                <input id="keyInput" type="password" placeholder="Paste your key..." />
                <button class="primary" onclick="saveSettings()">Save</button>
            </div>

            <div id="chat"></div>

            <div class="input-area">
                <textarea id="input" rows="3" placeholder="Спроси Himori... (Ctrl+Enter)"></textarea>
                <div class="controls">
                    <select id="modelSelect">
                        <option value="gemini-3.7-flash">gemini-3.7-flash</option>
                        <option value="gemini-3.5-flash-lite">gemini-3.5-flash-lite</option>
                        <option value="gemini-3.8-flash">gemini-3.8-flash</option>
                        <option value="gemini-flash-latest">gemini-flash-latest</option>
                    </select>
                    <label style="font-size: 11px;"><input type="checkbox" id="stuck"> Затык</label>
                    <button class="primary" onclick="send()">Send</button>
                </div>
            </div>

            <script>
                const vscode = acquireVsCodeApi();
                const chat = document.getElementById('chat');
                const input = document.getElementById('input');

                vscode.postMessage({ type: 'ready' });

                input.addEventListener('keydown', (e) => {
                    if (e.ctrlKey && e.key === 'Enter') {
                        e.preventDefault();
                        send();
                    }
                });

                function toggleSettings() {
                    const modal = document.getElementById('settingsModal');
                    modal.style.display = modal.style.display === 'flex' ? 'none' : 'flex';
                }

                function saveSettings() {
                    const mentorLanguage = document.getElementById('langInput').value.trim() || 'Russian';
                    const apiKey = document.getElementById('keyInput').value.trim();
                    vscode.postMessage({ type: 'saveSettings', mentorLanguage, apiKey });
                    toggleSettings();
                }

                function send() {
                    const text = input.value.trim();
                    if (!text) return;
                    const model = document.getElementById('modelSelect').value;
                    const stuck = document.getElementById('stuck').checked;

                    addMsg(text, 'user');
                    input.value = '';
                    vscode.postMessage({ type: 'ask', text, model, stuck });
                }

                window.addEventListener('message', event => {
                    const msg = event.data;
                    if (msg.type === 'init') {
                        document.getElementById('langInput').value = msg.settings.mentorLanguage;
                        document.getElementById('keyInput').value = msg.settings.apiKey;
                        document.getElementById('modelSelect').value = msg.settings.model;
                        msg.history.forEach(m => addMsg(m.text, m.role));
                    } else if (msg.type === 'reply') {
                        addMsg(msg.text, 'himori');
                    }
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