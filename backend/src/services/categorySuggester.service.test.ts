import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildCategoryPrompt, parseCategoryResponse} from './categorySuggester.service.ts';
import type {Category} from '../types/category.ts';

const categories: Category[] = [
    {id: 1, name: 'Groceries', color: '#6b9478'},
    {id: 2, name: 'Dining', color: '#c06c52'},
];

test('buildCategoryPrompt includes every category name', () => {
    const prompt = buildCategoryPrompt(['Walmart Houston TX'], categories);
    assert.ok(prompt.includes('Groceries'));
    assert.ok(prompt.includes('Dining'));
});

test('buildCategoryPrompt includes every description', () => {
    const prompt = buildCategoryPrompt(['Walmart Houston TX', 'Chipotle Mexican Grill'], categories);
    assert.ok(prompt.includes('Walmart Houston TX'));
    assert.ok(prompt.includes('Chipotle Mexican Grill'));
});

test('buildCategoryPrompt dedupes repeated descriptions', () => {
    const prompt = buildCategoryPrompt(['Walmart Houston TX', 'Walmart Houston TX'], categories);
    const occurrences = prompt.split('Walmart Houston TX').length - 1;
    assert.equal(occurrences, 1);
});

test('parseCategoryResponse resolves a matching category name to an existing suggestion, case-insensitively', () => {
    const result = parseCategoryResponse('{"Walmart Houston TX": "groceries"}', categories);
    assert.deepEqual(result, {'Walmart Houston TX': {kind: 'existing', categoryId: 1}});
});

test('parseCategoryResponse keeps an explicit null as a none suggestion', () => {
    const result = parseCategoryResponse('{"Some Merchant": null}', categories);
    assert.deepEqual(result, {'Some Merchant': {kind: 'none'}});
});

test('parseCategoryResponse treats an unrecognized category name as a proposed new category', () => {
    const result = parseCategoryResponse('{"Some Merchant": "Entertainment"}', categories);
    assert.deepEqual(result, {'Some Merchant': {kind: 'new', name: 'Entertainment'}});
});

test('parseCategoryResponse returns an empty object for malformed JSON', () => {
    const result = parseCategoryResponse('not json at all', categories);
    assert.deepEqual(result, {});
});

test('parseCategoryResponse returns an empty object for a non-object JSON value', () => {
    const result = parseCategoryResponse('["Groceries", "Dining"]', categories);
    assert.deepEqual(result, {});
});
