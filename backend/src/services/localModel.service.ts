import type {ChatMessage} from "../types/dashboardChat.ts";

const DEFAULT_URL = 'http://localhost:8085/v1';
const DEFAULT_MODEL = 'qwen4-35b-a3b';
// The model runs at roughly 15 tokens per second and answers one request at
// a time, so a long import (or a wait behind another request) takes a while.
const TIMEOUT_MS = 180_000;

/**
 * Sends a conversation to the local model server and returns its reply. Works
 * with any OpenAI-compatible server (llama.cpp, LM Studio, Ollama's /v1), set
 * with LOCAL_MODEL_URL and LOCAL_MODEL_NAME. Throws on any failure (server
 * off, timeout, error status, empty reply); the caller decides whether that
 * matters.
 */
export async function askLocalModel(messages: ChatMessage[], options: {json?: boolean} = {}): Promise<string> {
    const baseUrl = (process.env.LOCAL_MODEL_URL || DEFAULT_URL).replace(/\/+$/, '');

    const response = await fetch(`${baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
            model: process.env.LOCAL_MODEL_NAME || DEFAULT_MODEL,
            messages,
            stream: false,
            // Skip the model's reasoning step: these are short, simple answers.
            chat_template_kwargs: {enable_thinking: false},
            ...(options.json && {response_format: {type: 'json_object'}}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
    });

    if (!response.ok) {
        throw new Error(`Local model server responded with status ${response.status}`);
    }

    const body = await response.json() as {choices?: {message?: {content?: string}}[]};
    const content = body.choices?.[0]?.message?.content;
    if (!content) {
        throw new Error('Local model server returned an empty response');
    }
    return content;
}
