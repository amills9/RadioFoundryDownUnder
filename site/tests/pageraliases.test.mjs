// SPDX-License-Identifier: MIT
// Copyright (c) 2026 The RadioFoundry Authors

import assert from "node:assert/strict";
import { test } from "node:test";
import { activeAliasBank, encodeAliasBank, PAGER_BANK_SIZE, readAliasBanks, writeAliasBank } from "../static/js/codeplug/pageraliases.js";

test("pager aliases can be read, edited, and written back without replacing the previous bank", async () => {
	const flash = new Uint8Array(2 * PAGER_BANK_SIZE).fill(255);
	flash.set(encodeAliasBank([[123, "Demo", "Before"]], 8));
	const transport = {
		read: async (addr) => flash.slice(addr, addr + 4096),
		begin: async () => {},
		write: async (addr, data) => flash.set(data, addr),
		commit: async () => {},
		abort: async () => assert.fail("write aborted"),
	};
	const load = async () => activeAliasBank(await readAliasBanks(transport, 0));
	const initial = await load();
	assert.deepEqual(initial.rows, [[123, "Demo", "Before"]]);
	const edited = [[initial.rows[0][0], "Demo", "After"], ["0000456", "", "Added"]];
	await writeAliasBank(transport, 0, edited);
	assert.deepEqual(await load(), { index: 1, generation: 9, rows: [[123, "Demo", "After"], [456, "", "Added"]] });
	assert.deepEqual(flash.slice(0, PAGER_BANK_SIZE), encodeAliasBank(initial.rows, 8));
});

test("pager alias validation rejects duplicate decimal RICs with different padding", () => {
	assert.throws(() => encodeAliasBank([[123, "", "First"], ["0000123", "", "Second"]], 1), /duplicate RIC/);
});
