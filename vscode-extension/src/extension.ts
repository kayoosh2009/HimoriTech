import * as vscode from 'vscode';

export function activate(context: vscode.ExtensionContext) {
    const provider = new HimoriChatProvider(context.extensionUri);
    context.subscriptions.push(
        vscode.window.registerWebviewViewProvider('himori.chatView', provider)
    );
}

class HimoriChatProvider implements vscode.WebviewViewProvider {
    constructor(private readonly extensionUri: vscode.Uri) {}

    resolveWebviewView(webviewView: vscode.WebviewView) {
        webviewView.webview.options = {
            enableScripts: true,
            localResourceRoots: [vscode.Uri.joinPath(this.extensionUri, 'media')]
        };
        webviewView.webview.html = this.getHtml(webviewView.webview);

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

    private getHtml(webview: vscode.Webview): string {
        const logoUri = webview.asWebviewUri(
            vscode.Uri.joinPath(this.extensionUri, 'media', 'logo.png')
        );

        return `<!DOCTYPE html>
        <html>
        <head>
            <style>
                body {
                    margin: 0;
                    height: 100vh;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                }
                img {
                    max-width: 120px;
                    height: auto;
                }
            </style>
        </head>
        <body>
            <img src="${logoUri}" alt="Himori Logo" />
        </body>
        </html>`;
    }
}