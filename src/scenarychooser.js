'use strict';

import m from 'mithril';
import _ from './translate';
import Select from './mdc/select';
import Button from './mdc/button';
import Revote, { ALL_PROVINCES, NO_PROVINCE } from './revote.js';

var ScenaryChooser = {};
ScenaryChooser.view = function(vn) {
	var provinceOptions = [
		{ text: _("All"), value: ALL_PROVINCES },
		...Revote.provinces().map(function(province) {
			return { text: province, value: province };
		}),
		{ text: _("Theoretical scenarios"), value: NO_PROVINCE },
	];
	var options = Revote.filteredScenarioIndexes().map(function(i) {
		var scenario = Revote.scenarios[i];
		return {
			text: scenario.id,
			value: i,
		};
	});
	return m('.scenariochooser', [
		m(Select, {
			id: 'provincechooser',
			label: _("Province"),
			nohelp: true,
			required: true,
			value: Revote.provinceFilter,
			onchange: function(ev) {
				Revote.setProvinceFilter(ev.target.value);
			},
			options: provinceOptions,
		}),
		m(Select, {
			id: 'scenariochooser',
			label: _("Scenario"),
			nohelp: true,
			required: true,
			value: Revote.scenarioIndex(),
			onchange: function(ev) {
				Revote.scenarioIndex(ev.target.value);
			},
			options: options,
		}),
		m(Button, {
			raised: true,
			title: _("Previous scenario on the list"),
			onclick: function() {
				Revote.prevScenario();
			},
		}, '<'),
		m(Button, {
			raised: true,
			title: _("Next scenario on the list"),
			onclick: function() {
				Revote.nextScenario();
			},
		}, '>'),
	]);
};

export default ScenaryChooser;

// vim: noet ts=4 sw=4
