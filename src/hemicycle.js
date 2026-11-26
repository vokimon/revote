'use strict';

import m from 'mithril';
import * as d3 from 'd3';
import Revote from './revote.js';

var percent = function(some, all) { return d3.format('.2%')(some/all);};

class HemicycleD3 {
	constructor(element, props) {
		const WIDTH = 600;
		const HEIGHT = 300;
		const INNER_RADIUS_RATIO = 1/3;
		const LABEL_OFFSET_X = 0;
		const LABEL_OFFSET_Y = -20;

		var bbox = {width: WIDTH, height: HEIGHT};
		var r = Math.min(bbox.width/2, bbox.height);

		this.svg = d3.select(element)
			.append('svg')
				.attr('viewBox', `0 0 ${WIDTH} ${HEIGHT}`)
				.attr('preserveAspectRatio', 'xMidYMid meet')
			;
		this.chart = this.svg
			.append('g')
				.attr('transform', 'translate('+bbox.width/2+' '+bbox.height+')')
			;
		this.arcs = d3.arc()
			.innerRadius(r*INNER_RADIUS_RATIO)
			.outerRadius(r)
			;
		this.chart.append('text')
			.attr('x', LABEL_OFFSET_X)
			.attr('y', LABEL_OFFSET_Y)
			.attr('text-anchor', 'middle')
			.attr('font-weight', 'bold')
			.attr('font-size', '120%')
			.text(props.label)
			;
		this.previousOptions = []
		this.currentSectors = new Map();
		this.duration = 750;
		this.minVisualAngle = 0.005;
		this.startAngle = -Math.PI / 2;
		this.endAngle = Math.PI / 2;
		this.labelVisibilityThreshold = 0.02
		this.update(props)
	}

	update(props) {
		const { options } = props;
		if (!options.length) return;
		// TODO: Receive those functions as options
		var identity = option => Revote.optionIdentity(option);
		var value  = option => option[props.attribute || 'seats'] || 0
		var color = option => Revote.color(option.id)
		var label = option => option.nocandidature ? option.name : option.id
		const newIndices = new Map(
			options.map((option, i) => [identity(option), i])
		);
		var title = option => {
			let id = identity(option)
			let index = newIndices.get(id)
			if (index === undefined) return // TODO:
			const title = Revote.optionDescription(index) // TODO: Id should suffice
			return title
		}

		const oldById = new Map(
			this.previousOptions.map(d => [identity(d), d])
		);

		const newById = new Map(
			options.map(d => [identity(d), d])
		);

		// Preserve the previous order and append incoming options.
		const sectorData = [
			...this.previousOptions.map(option => {
				const id = identity(option);
				const next = newById.get(id);

				return {
					id,
					option: next ?? option,
					fromValue: value(option),
					toValue: next ? value(next) : 0,
					exiting: !next,
					entering: false,
				};
			}),
			...options
				.filter(option => !oldById.has(identity(option)))
				.filter(option => (props.shownovote || !option.nocandidature))
				.map(option => ({
					id: identity(option),
					option,
					fromValue: 0,
					toValue: value(option),
					exiting: false,
					entering: true,
				}))
		];

		const calculateTargets = (items, getValue) => {
			const total = d3.sum(items, d => getValue(d));
			let angle = this.startAngle;

			const targets = items.map(d => {
				const size = total
					? (this.endAngle - this.startAngle) * getValue(d) / total
					: 0;

				const result = {
					startAngle: angle,
					endAngle: angle + size
				};

				angle += size;
				return result;
			});
			const map = new Map(items.map((d, i) => [d.id, targets[i]]))
			return [map, total]
		};
		const visibleOptions = options.filter(option => (props.shownovote || !option.nocandidature))
		const [resizeTargetsById, oldTotal] = calculateTargets(sectorData, d => d.toValue)
		const total = d3.sum(visibleOptions, o => value(o))

		// Read current geometry by identity.
		const fromById = new Map(sectorData.map(d =>
			[
				d.id,
				this.currentSectors.get(d.id) ?? {
					startAngle: this.endAngle,
					endAngle: this.endAngle
				},
			]
		))

		// Update sector paths.
		const sectors = this.chart
			.selectAll('.sector')
			.data(sectorData, d => d.id)
			.join('path')
				.attr('class', 'sector');

		const labels = this.chart
			.selectAll('.sectorlabel')
			.data(sectorData, d => d.id)
			.join('text')
				.attr('class', 'sectorlabel')
				.attr('text-anchor', 'middle')
				.attr('dominant-baseline', 'auto')
				.attr("fill", "white")
				.attr("stroke", "#777")
				.attr('font-weight', 'bold')
				.attr('font-size', '160%')
				.style('pointer-events', 'none')
				.text(d => {
					const percentage = total > 0 ? d.toValue / total : 0;
					const name = label(d.option)
					return `${name}\n${percent(percentage * Math.PI, Math.PI)}`;
				});

		sectors.attr('fill', d => color(d.option));

		const animateSectors = (target) => {
			const transitions = []
			sectors.each((d, i, nodes) => {
				const optionId = d.id
				const interpolateStart = d3.interpolateNumber(
					fromById.get(optionId).startAngle,
					target.get(optionId).startAngle,
				);

				const interpolateEnd = d3.interpolateNumber(
					fromById.get(optionId).endAngle,
					target.get(optionId).endAngle
				);

				const resizeTransition = d3.select(nodes[i])
					.interrupt()
					.transition()
					.duration(this.duration)
				transitions.push(
					resizeTransition
						.end()
						.catch(error => error) // Interrupted animations throw
				)
				resizeTransition
					.attrTween('d', () => t => {
						const a = interpolateStart(t);
						const b = interpolateEnd(t);
						const midAngle = (a + b) / 2;

						const centroid = this.arcs.centroid({
							...d,
							startAngle: a,
							endAngle: b
						});
						const showLabel = total > 0 &&
							d.toValue / total >= this.labelVisibilityThreshold
						labels
							.filter(label => label.id === d.id)
							.style('display', showLabel ? null : 'none')
							.attr('dx', centroid[0] * 1)
							.attr('dy', centroid[1] * 1.2)
						this.currentSectors.set(d.id, {
							startAngle: a,
							endAngle: b
						});

						return this.arcs({
							...d,
							startAngle: a,
							endAngle: Math.max(
								b,
								a + this.minVisualAngle
							)
						});
					})
			});
			return transitions
		};

		const transitions = animateSectors(resizeTargetsById);
		sectors.each(function(d) {
			d3.select(this)
				.selectAll('title')
				.data([d])
				.join('title')
				.text(d => title(d.option));
		});
		sectors
			.on('click', (d) => {
				const i = newIndices.get(identity(d.option));
				if (i !== undefined) props.onoptionclicked?.(i);
			})
			.on('contextmenu', (d) => {
				const i = newIndices.get(identity(d.option));
				if (i !== undefined) {
					event.preventDefault();
					props.onoptioncontext?.(i);
				}
			});

		this.previousOptions = sectorData.map(d=>d.option);
	}

	destroy() {
		this.svg.interrupt();
		this.svg.remove();
	}
}

var Hemicycle = {};

function getProps(vn) {
	return {
		...vn.attrs,
		options: Revote.scenario()?.options ?? []
	};
}

Hemicycle.view = function(vn) {
	return m('.hemicycle');
};
Hemicycle.oninit = function(vn) {
	vn.state.unsubscribe = Revote.subscribe(
		() => vn.state.hemicycle?.update(getProps(vn))
	);
};
Hemicycle.onupdate = function(vn) {
	vn.state.hemicycle?.update(getProps(vn))
};
Hemicycle.oncreate = function(vn) {
	vn.state.hemicycle = new HemicycleD3(vn.dom, getProps(vn));
};
Hemicycle.onremove = function(vn) {
	vn.state.unsubscribe?.();
	vn.state.hemicycle?.destroy();
	vn.state.hemicycle = null;
}


export default Hemicycle;

// vim: noet ts=4 sw=4
