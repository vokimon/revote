import { describe, test, expect, vi } from 'vitest';
import { schemeCategory10 } from 'd3';
import pristineData from '../src/data/2023-07-23-Cantabria-congreso.yaml';
import { parseScenarioFilename } from '../src/stockscenarios.js';
import tasks from '../src/tasks.js';

globalThis.window = { location: { hash: '' } };
globalThis.location = globalThis.window.location;
vi.mock('mithril', () => ({
    default: { redraw: () => {} },
}));
const { default: Revote, ALL_PROVINCES, NO_PROVINCE } = await import('../src/revote.js') // Async for the window hack to work

const pristine = structuredClone(pristineData);

let pendingTasks = 0;
tasks.subscribe(
	() => pendingTasks++,
	() => pendingTasks--,
);

function flushLoad() {
	// Only wait for a task that is already running
	if (pendingTasks === 0) return Promise.resolve();
	return new Promise(resolve => {
		const unsubscribe = tasks.subscribe(null, () => {
			unsubscribe();
			resolve();
		});
	});
}

function injectShallowScenarios(...scenarioDatas) {
	Revote.scenarios.length = 0;
	for (const scenarioData of scenarioDatas) {
		Revote.scenarios.push({
			...parseScenarioFilename(scenarioData.filename),
			promise: () => scenarioData,
		});
	}
	Revote._scenarioIndex = undefined;
	Revote.provinceFilter = ALL_PROVINCES;
}

async function injectPoll(scenarioData) {
	injectShallowScenarios(scenarioData);
	Revote.scenarioIndex(0);
	await flushLoad();
	return Revote.scenario();
}

async function freshScenario() {
	const scenarioData = structuredClone(pristine);
	scenarioData.filename = '2023-07-23-Cantabria-congreso.yaml';
	scenarioData.candidatures.sort(function(a, b) { return b.votes - a.votes; });
	return injectPoll(scenarioData);
}

function candidatureIndex(poll, id) {
	return poll.candidatures.findIndex(c => c.id === id);
}

function optionIndex(poll, id) {
	return poll.options.findIndex(o => o.id === id);
}
describe("Revote", () =>{

    test('scenario list is available before any data is loaded', () => {
        injectShallowScenarios({ filename: '2023-07-23-Cantabria-congreso.yaml' });
        expect(Revote.scenarios.map(s => s.id)).toEqual(['2023-07-23-Cantabria-congreso']);
        expect(Revote.scenarios[0].data).toBeUndefined();
    });

    test('scenario data loads on demand after selection', async () => {
        injectShallowScenarios({ ...structuredClone(pristine), filename: '2023-07-23-Cantabria-congreso.yaml' });
        Revote.scenarioIndex(0);
        expect(Revote.scenario()).toBeUndefined();
        await flushLoad();
        expect(Revote.scenario()).toBeDefined();
    });

    test('transfer keeps the total of votes and yields the expected seats', async () => {
        const poll = await freshScenario();
        Revote.transfer(poll, candidatureIndex(poll, 'PSOE'), optionIndex(poll, 'SUMAR'), 30000);
        const seats = Object.fromEntries(poll.candidatures.map(c => [c.id, c.dhondtseats]));
        expect(seats).toEqual({
            PP: 2, PSOE: 1, VOX: 1, SUMAR: 1,
            PACMA: 0, FO: 0, PCTE: 0, "RECORTES CERO": 0,
        });
        expect(poll.candidatures.reduce((sum, c) => sum + c.votes, 0)).toBe(346888);
    });

    test('threshold stays stable across recomputes after a transfer to abstention', async () => {
        const poll = await freshScenario();
        const pp = candidatureIndex(poll, 'PP');
        const abstention = optionIndex(poll, 'abstention');
        Revote.transfer(poll, pp, abstention, 10000);
        const before = poll.threshold;
        Revote.transfer(poll, pp, abstention, 0);
        expect(poll.threshold).toBe(before);
    });

    test('transfer updates nextPrice', async () => {
        const poll = await freshScenario();
        Revote.transfer(poll, candidatureIndex(poll, 'PSOE'), optionIndex(poll, 'SUMAR'), 30000);
        const expected = Math.max(...poll.candidatures.map(c => c.votes / (c.seats + 1)));
        expect(poll.nextPrice).toBe(expected);
    });

    test('nextPrice ignores votes of candidatures below the threshold', async () => {
        const poll = await injectPoll({
            filename: 'synthetic.yaml',
            seats: 5,
            threshold_percent: 25,
            census: 1200,
            abstention: 0,
            nullvotes: 0,
            blankvotes: 0,
            candidatures: [
                { id: 'winner', votes: 1000, seats: 0 },
                { id: 'belowThreshold', votes: 200, seats: 0 },
            ],
        });
        expect(poll.nextPrice).toBe(1000 / 6);
    });

    test('remainderFactor averages only candidatures above the marginality factor', async () => {
        const poll = await injectPoll({
            filename: 'synthetic.yaml',
            seats: 1,
            threshold_percent: 20,
            census: 310,
            abstention: 0,
            nullvotes: 0,
            blankvotes: 0,
            candidatures: [
                { id: 'winner', votes: 100, seats: 1 }, // Marks the prices
                { id: 'bigChallenger', votes: 75, seats: 0 },
                { id: 'otherChallenger', votes: 75, seats: 0 },
                { id: 'belowThreshold', votes: 40, seats: 0 },
                { id: 'marginal', votes: 29, seats: 0 }, // Excluded for mean
            ],
        });
        expect(poll.remainderFactor).toBe((75 + 75 +  40) / 100 / 4);
    });

    describe('optionIdentity', () => {
        test('identifies equivalent candidatures', () => {
            expect(Revote.optionIdentity({id: 'CiU'}))
                .toBe(Revote.optionIdentity({id: 'PDPC'}));
        });

        test('identifies equivalent parties', () => {
            expect(Revote.optionIdentity({id: 'ERC'}))
                .toBe(Revote.optionIdentity({id: 'ESQUERRA'}));
        });

        test('uses normalized names for ungrouped options', () => {
            expect(Revote.optionIdentity({
                id: 'unknown-1',
                name: 'Partido X'
            })).toBe('name:partido x');

            expect(Revote.optionIdentity({
                id: 'unknown-2',
                name: ' partido   x '
            })).toBe('name:partido x');
        });

        test('keeps non-vote options independent', () => {
            expect(Revote.optionIdentity({
                id: 'abstention',
                nocandidature: true
            })).toBe('nonvote:abstention');
        });
    });

    describe('color', () => {
        async function colorByOption(options) {
            vi.resetModules();
            const { default: freshRevote } = await import('../src/revote.js');
            return Object.fromEntries(options.map(
                option => [option.name, freshRevote.color(option)]
            ));
        }

        test('color of grouped candidature returns its group color', () => {
            expect(Revote.color({ id: 'PSOE' })).toBe('orangered');
        });

        test('color of grouped non-vote returns its group color', () => {
            expect(Revote.color({ id: 'abstention', nocandidature: true })).toBe('#111');
        });

        test('color of a renamed continuation matches its previous id', () => {
            const previous = Revote.color({ id: 'BNG', name: 'Bloque Nacionalista Galego' });
            const renamed = Revote.color({ id: 'B.N.G.', name: 'Bloque Nacionalista Galego' });
            expect(renamed).toBe(previous);
        });

        test('color of ungrouped option belongs to the palette', () => {
            expect(schemeCategory10).toContain(
                Revote.color({ id: 'unknown-id', name: 'Partido X' })
            );
        });

        test('color does not depend on the order options are queried', async () => {
            const options = [
                { id: 'first-id', name: 'Partido Primero' },
                { id: 'second-id', name: 'Partido Segundo' },
            ];
            const forward = await colorByOption(options);
            const backward = await colorByOption([...options].reverse());
            expect(backward).toEqual(forward);
        });
    });

    describe('province filter', () => {
        const shallowFiles = [
            '2011-11-20-Barcelona-congreso.yaml',
            '2023-07-23-Cantabria-congreso.yaml',
            '2010-11-28-Barcelona-parlament.yaml',
            'theory-minprice.yaml',
        ];

        function injectShallowProvinces() {
            injectShallowScenarios(...shallowFiles.map(filename => ({ filename })));
        }

        async function injectLoadableProvinces() {
            injectShallowScenarios(...shallowFiles.slice(0, 3).map(
                filename => ({ ...structuredClone(pristine), filename })
            ));
            Revote.scenarioIndex(1); // Cantabria
            await flushLoad();
        }

        test('provinces skips theoretical scenarios and repeats no province', () => {
            injectShallowProvinces();
            expect(Revote.provinces()).toEqual(['Barcelona', 'Cantabria']);
        });

        test('filteredScenarioIndexes returns all indexes when filter is all provinces', () => {
            injectShallowProvinces();
            expect(Revote.filteredScenarioIndexes()).toEqual([0, 1, 2, 3]);
        });

        test('filteredScenarioIndexes keeps only indexes of the selected province', () => {
            injectShallowProvinces();
            Revote.provinceFilter = 'Barcelona';
            expect(Revote.filteredScenarioIndexes()).toEqual([0, 2]);
        });

        test('filteredScenarioIndexes keeps theoretical scenarios under their own filter', () => {
            injectShallowProvinces();
            Revote.provinceFilter = NO_PROVINCE;
            expect(Revote.filteredScenarioIndexes()).toEqual([3]);
        });

        test('setProvinceFilter jumps to the first scenario of that province', async () => {
            await injectLoadableProvinces();
            Revote.setProvinceFilter('Barcelona');
            await flushLoad();
            expect(Revote.provinceFilter).toBe('Barcelona');
            expect(Revote.scenarioIndex()).toBe(0);
        });

        test('nextScenario wraps inside the province filter', async () => {
            await injectLoadableProvinces();
            Revote.setProvinceFilter('Barcelona');
            await flushLoad();
            Revote.nextScenario();
            await flushLoad();
            expect(Revote.scenarioIndex()).toBe(2);
            Revote.nextScenario();
            await flushLoad();
            expect(Revote.scenarioIndex()).toBe(0);
        });

        test('prevScenario wraps inside the province filter', async () => {
            await injectLoadableProvinces();
            Revote.setProvinceFilter('Barcelona');
            await flushLoad();
            Revote.prevScenario();
            await flushLoad();
            expect(Revote.scenarioIndex()).toBe(2);
        });
    });
});
