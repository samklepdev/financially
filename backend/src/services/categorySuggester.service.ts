import type {Category} from "../types/category.ts";
import {CategoryService} from "./categories.service.ts";
import {askLocalModel} from "./localModel.service.ts";

const categoryService = new CategoryService();

/**
 * Builds the prompt sent to the local model, listing the user's
 * existing categories and the (deduplicated) transaction descriptions that
 * still need a category guessed, after exact-history and keyword-rule
 * matching already came up empty for them.
 */
export function buildCategoryPrompt(descriptions: string[], categories: Category[]): string {
    const uniqueDescriptions = [...new Set(descriptions)];
    const categoryNames = categories.map((c) => c.name);

    return [
        'You are categorizing personal bank transactions for a budgeting app.',
        categoryNames.length > 0
            ? `Existing categories: ${categoryNames.join(', ')}`
            : 'Existing categories: none yet — propose a sensible new category for every transaction.',
        'Transaction descriptions to categorize:',
        ...uniqueDescriptions.map((d) => `- ${d}`),
        '',
        'Respond with ONLY a JSON object. Each key must be one of the exact ' +
        'transaction descriptions listed above, verbatim. For each one: if one ' +
        'of the existing categories fits well, use that exact category name as ' +
        'the value. If none of the existing categories fit, propose a short, ' +
        'sensible new category name instead (e.g. "Pet Care", "Home Improvement"). ' +
        'If you genuinely cannot tell what the transaction is for, use null.',
    ].join('\n');
}

export type CategorySuggestion =
    | {kind: 'existing', categoryId: number}
    | {kind: 'new', name: string}
    | {kind: 'none'};

/**
 * Parses the model's JSON response into a description -> CategorySuggestion
 * map. A value matching an existing category (case-insensitively) resolves
 * to {kind: 'existing'}; any other non-empty string is treated as a
 * proposed new category name ({kind: 'new'}) rather than discarded — the
 * caller (resolveNewCategories, confirm-time only) decides whether to
 * actually create it. null, or anything that isn't a non-empty string,
 * resolves to {kind: 'none'}.
 */
export function parseCategoryResponse(raw: string, categories: Category[]): Record<string, CategorySuggestion> {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return {};
    }

    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return {};
    }

    const result: Record<string, CategorySuggestion> = {};
    for (const [description, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value !== 'string' || value.trim() === '') {
            result[description] = {kind: 'none'};
            continue;
        }
        const match = categories.find((c) => c.name.toLowerCase() === value.toLowerCase());
        result[description] = match
            ? {kind: 'existing', categoryId: match.id}
            : {kind: 'new', name: value.trim()};
    }
    return result;
}

/**
 * Asks the local model to guess a category for each description that
 * neither exact-history nor keyword-rule matching could resolve. Entirely
 * best-effort: any failure (server off, timeout, a bad or malformed
 * response) resolves to an empty map rather than throwing, so import keeps
 * working exactly as it does without this layer.
 */
export async function suggestCategories(descriptions: string[]): Promise<Record<string, CategorySuggestion>> {
    if (descriptions.length === 0) {
        return {};
    }

    const categories = categoryService.getAllCategories();

    try {
        const reply = await askLocalModel(
            [{role: 'user', content: buildCategoryPrompt(descriptions, categories)}],
            {json: true},
        );
        return parseCategoryResponse(reply, categories);
    } catch {
        return {};
    }
}
