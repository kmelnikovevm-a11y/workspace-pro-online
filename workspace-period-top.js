"use strict";

const WorkspacePeriodTop = (() => {
    const models = ["CS145", "CS133"];
    const stages = ["INI", "EOL", "QUIT"];
    const modes = ["first", "events"];
    const maxDays = 366;
    const maxRows = 150000;
    const text = v => String(v ?? "").trim();
    const normalized = v => text(v).toUpperCase();
    const fail = msg => { throw new Error(msg); };

    function validDay(day) {
        if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
        const ms = Date.parse(day + "T00:00:00Z");
        return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day;
    }

    function dayOf(value, workbook) {
        if (typeof value === "number") {
            const d = XLSX.SSF.parse_date_code(value, {date1904: !!workbook.Workbook?.WBProps?.date1904});
            if (!d) return "";
            value = [String(d.y).padStart(4, "0"), String(d.m).padStart(2, "0"), String(d.d).padStart(2, "0")].join("-");
        }
        const raw = text(value);
        const day = /^\d{4}-\d{2}-\d{2}(?:$|[ T]\d{2}:\d{2})/.test(raw) ? raw.slice(0, 10) : "";
        return validDay(day) ? day : "";
    }

    function sheetRows(workbook, name) {
        const nameFound = workbook.SheetNames.find(n => n.trim().toLowerCase() === name.toLowerCase());
        if (!nameFound) return null;
        const sheet = workbook.Sheets[nameFound];
        const ref = sheet["!ref"];
        if (!ref) return [];
        const range = XLSX.utils.decode_range(ref);
        if (range.e.r - range.s.r + 1 > maxRows || range.e.c - range.s.c + 1 > 128) {
            fail("Лист «" + name + "» превышает допустимый размер для пересчёта TOP.");
        }
        return XLSX.utils.sheet_to_json(sheet, {header: 1, raw: true, defval: null, blankrows: false});
    }

    function columns(row, names) {
        if (!row) return null;
        const keys = row.map(v => text(v).toLowerCase());
        if (!names.every(name => keys.indexOf(name) >= 0 && keys.indexOf(name) === keys.lastIndexOf(name))) return null;
        const idx = names.map(name => keys.indexOf(name));
        return cells => idx.map(i => cells[i]);
    }

    function makeTable(rows) {
        const byDay = new Map();
        for (const row of rows) {
            if (!byDay.has(row.day)) byDay.set(row.day, []);
            byDay.get(row.day).push(row);
        }
        const days = [...byDay.keys()].sort();
        if (days.length > maxDays) fail("Пересчёт TOP поддерживает до 366 дней с записями на модель. Сократи отчётный период.");
        const counts = [];
        for (let first = 0; first < days.length; first++) {
            const scores = new Map();
            const distinct = new Set();
            const leaders = stages.map(() => []);
            for (let end = first; end < days.length; end++) {
                for (const {stage, group, id} of byDay.get(days[end])) {
                    if (id !== null) {
                        if (distinct.has(id)) continue;
                        distinct.add(id);
                    }
                    const n = (scores.get(group) || 0) + 1;
                    scores.set(group, n);
                    const top = leaders[stages.indexOf(stage)];
                    const old = top.findIndex(item => item.group === group);
                    if (old >= 0) top.splice(old, 1);
                    top.push({group, n});
                    top.sort((a, b) => b.n - a.n || (a.group < b.group ? -1 : a.group > b.group ? 1 : 0));
                    if (top.length > 3) top.pop();
                }
                for (const top of leaders) for (let i = 0; i < 3; i++) counts.push(top[i]?.n || 0);
            }
        }
        return [days, counts];
    }

    function firstTest(workbook, coverage) {
        const read = [];
        for (const model of models) {
            const name = "Data " + model.toLowerCase();
            const sheet = sheetRows(workbook, name);
            const c = columns(sheet?.[0], ["statistic text", "result", "test place", "ptb text", "dtc code", "first test time"]);
            if (!c) return null;
            const days = coverage.get(model);
            if (!days) return null;
            const rows = [];
            for (const cells of sheet.slice(1)) {
                const [kind, result, rawStage, block, dtc, when] = c(cells);
                const stage = normalized(rawStage);
                if (normalized(kind) !== "DTC LIST" || normalized(result) !== "NOK" || !stages.includes(stage)) continue;
                const day = dayOf(when, workbook);
                if (!day || !text(block) || !text(dtc)) continue;
                if (day < days[0] || day > days[1]) continue;
                const group = JSON.stringify([stage, normalized(block), normalized(dtc)]);
                rows.push({stage, day, group, id: null});
            }
            read.push(rows);
        }
        if (!read.some(rows => rows.length)) return null;
        return read.map(makeTable);
    }

    function eventLog(workbook, coverage) {
        const sheet = sheetRows(workbook, "TOP Events");
        if (!sheet) return null;
        const meta = sheet[0];
        const start = dayOf(meta?.[1], workbook);
        const finish = dayOf(meta?.[3], workbook);
        if (normalized(meta?.[0]) !== "COVERAGE FROM" || normalized(meta?.[2]) !== "COVERAGE TO" || !start || !finish || start > finish) {
            fail("Лист TOP Events: укажи границы полного журнала в строке Coverage from / Coverage to.");
        }
        if (models.some(model => !coverage.has(model) || start > coverage.get(model)[0] || finish < coverage.get(model)[1])) {
            fail("Журнал TOP Events должен покрывать весь период отчёта по обеим моделям.");
        }
        const c = columns(sheet[1], ["date", "model", "stage", "block", "dtc", "vehicle id"]);
        if (!c) fail("Лист TOP Events: нужны столбцы Date, Model, Stage, Block, DTC, Vehicle ID.");
        const rows = models.map(() => []);
        for (const [i, cells] of sheet.slice(2).entries()) {
            const [when, rawModel, rawStage, block, dtc, vehicle] = c(cells);
            const model = normalized(rawModel);
            const stage = normalized(rawStage);
            const day = dayOf(when, workbook);
            if (stage === "REP") continue;
            if (!day || !models.includes(model) || !stages.includes(stage) || !text(block) || !text(dtc) || !text(vehicle) || day < start || day > finish) {
                fail("Лист TOP Events: неполная или неверная запись №" + (i + 1) + " после заголовка.");
            }
            const [from, to] = coverage.get(model);
            if (day < from || day > to) continue;
            const group = JSON.stringify([stage, normalized(block), normalized(dtc)]);
            const id = JSON.stringify([group, normalized(vehicle)]);
            rows[models.indexOf(model)].push({stage, day, group, id});
        }
        return rows.map(makeTable);
    }

    function coverageOf(trend) {
        const coverage = new Map();
        for (const row of trend) {
            const pair = coverage.get(row.model) || [row.date, row.date];
            if (row.date < pair[0]) pair[0] = row.date;
            if (row.date > pair[1]) pair[1] = row.date;
            coverage.set(row.model, pair);
        }
        return coverage;
    }

    function prepare(workbook, trend) {
        const coverage = coverageOf(trend);
        const first = firstTest(workbook, coverage);
        const events = eventLog(workbook, coverage);
        return {...(first ? {first} : {}), ...(events ? {events} : {})};
    }

    function validate(value, trend) {
        if (!value || Array.isArray(value) || typeof value !== "object") fail("Некорректный формат рейтинга TOP по датам.");
        const keys = Object.keys(value);
        if (!keys.length || keys.some(k => !modes.includes(k))) fail("Недопустимый режим рейтинга TOP.");
        const coverage = coverageOf(trend);
        const result = {};
        for (const mode of keys) {
            const tables = value[mode];
            if (!Array.isArray(tables) || tables.length !== models.length) fail("Некорректный рейтинг по моделям.");
            result[mode] = tables.map((table, i) => {
                if (!Array.isArray(table) || table.length !== 2) fail("Некорректная таблица TOP по датам.");
                const [days, counts] = table;
                const span = coverage.get(models[i]);
                if (!Array.isArray(days) || days.length > maxDays || !Array.isArray(counts) ||
                    counts.length !== days.length * (days.length + 1) / 2 * 9 ||
                    days.some((d, j) => !validDay(d) || !span || d < span[0] || d > span[1] || (j > 0 && days[j - 1] >= d))) {
                    fail("Некорректные даты рейтинга TOP.");
                }
                for (let j = 0; j < counts.length; j += 3) {
                    const a = counts[j], b = counts[j + 1], c = counts[j + 2];
                    if (![a, b, c].every(n => Number.isSafeInteger(n) && n >= 0 && n <= maxRows) || a < b || b < c) {
                        fail("Некорректные значения рейтинга TOP.");
                    }
                }
                return [days.slice(), counts.slice()];
            });
        }
        return result;
    }

    function rowsFor(tables, from, to) {
        if (!validDay(from) || !validDay(to) || from > to) return [];
        const rows = [];
        tables.forEach(([days, counts], i) => {
            const a = days.findIndex(day => day >= from);
            if (a < 0 || days[a] > to) return;
            let b = a;
            while (b + 1 < days.length && days[b + 1] <= to) b++;
            const offset = (a * days.length - a * (a - 1) / 2 + b - a) * 9;
            for (let j = 0; j < 9; j++) {
                const errors = counts[offset + j];
                if (errors) rows.push({model: models[i], stage: stages[Math.floor(j / 3)], rank: j % 3 + 1, errors});
            }
        });
        return rows;
    }

    return Object.freeze({prepare, validate, rowsFor});
})();
