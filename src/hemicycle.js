'use strict';

import m from 'mithril';
import * as d3 from 'd3';
import Revote from './revote.js';

var percent = function(some, all) { return d3.format('.2%')(some/all);};

function repeated(array, attrib = d=>d) {
	const seen = new Set();
	const repeated = new Set();

	array.forEach(obj => {
      let val = attrib(obj)
	  if (seen.has(val)) {
		repeated.add(val)
	  } else {
		seen.add(val)
	  }
	})

	return [...repeated]
}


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
			.text(props.caption)
			;
		this.previousOptions = []
		this.duration = 1000;
		this.minVisualAngle = 0.0005;
		this.startAngle = -Math.PI / 2;
		this.endAngle = Math.PI / 2;
		this.labelVisibilityThreshold = 0.02
		this.update(props)
		this.updateNumber = 0
	}

	update(props) {
		const {
				options,
				identity,
				color,
				label,
				title,
				reorder = true,
		} = props;

		// Do not proceed on empty options or no changes
		if (!options.length) return;
		if (JSON.stringify(options) == this.previousOptions) return

		this.previousOptions = JSON.stringify(options)
		var currentUpdate = ++this.updateNumber

		var value  = option => option[props.attribute || 'seats'] || 0
		const hostIndexes = new Map(
			// It is important to keep the original order
			// This caller uses that index not the id to refer items.
			options.map((option, i) => [identity(option), i])
		);

		const newById = new Map(
			options.map(d => [identity(d), d])
		);

		const targetOptions = options.filter(option => (props.shownovote || !option.nocandidature))

		// Preserve the previous order
		const preservedData = this.chart
			.selectAll('.sector')
			.data()
			.sort((da,db) => da.current[0] > db.current[0])
			.map(d => {
				const id = identity(d.option);
				const newOptionVersion = newById.get(id);

				return {
					id,
					option: newOptionVersion ?? d.option,
					fromValue: value(newOptionVersion ?? d.option),
					toValue: newOptionVersion!==undefined ? value(newOptionVersion) : 0,
					current: d.current,
				};
			})
		const firstNonVoteAngle = preservedData
			.filter((d) => d.option.nocandidature)
			.reduce(
				(max, d) => Math.min(max, d.current[0]), 
				this.endAngle,
			)
		// and append incoming options.
		const preservedIds = new Set(preservedData.map(d => d.id))
		const enterData = targetOptions
			.filter(option => !preservedIds.has(identity(option)))
			.map(option => ({
				id: identity(option),
				option,
				fromValue: 0,
				toValue: value(option),
				current: [firstNonVoteAngle, firstNonVoteAngle],
			}))

		const sectorData = [
			...preservedData.filter(d=>!d.option.nocandidature),
			...enterData.filter(d=>!d.option.nocandidature),
			...enterData.filter(d=>d.option.nocandidature),
			...preservedData.filter(d=>d.option.nocandidature),
		]
		const sectorDataById = new Map(
			sectorData.map(d => [d.id, d])
		)
		const repeatedIds = repeated(sectorData, d=>d.id)
		repeatedIds.length && console.log({repeatedIds})

		const calculateTargets = (items, getId, getValue, targetAttribute) => {
			const total = d3.sum(items, d => getValue(d));
			let angle = this.startAngle;

			items.forEach(d => {
				const id = getId(d)
				const datum = sectorDataById.get(id)
				if (datum === undefined) return
				const size = total
					? Math.PI * getValue(d) / total
					: 0;
				datum[targetAttribute] = [angle, angle+size]
				angle += size;
			});
			return total
		};
		calculateTargets(
			sectorData,
			d => d.id,
			d => d.toValue,
			"resized",
		)
		const total = calculateTargets(
			targetOptions,
			d => identity(d),
			d => value(d),
			"reordered"
		)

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

		sectors.each(function(d) {
			d3.select(this)
				.selectAll('title')
				.data([d])
				.join('title')
				.text(d => title(d.option));
		});
		sectors
			.on('click', (d) => {
				const i = hostIndexes.get(identity(d.option));
				if (i !== undefined) props.onoptionclicked?.(i);
			})
			.on('contextmenu', (d) => {
				const i = hostIndexes.get(identity(d.option));
				if (i !== undefined) {
					event.preventDefault();
					props.onoptioncontext?.(i);
				}
			});

		const animateSectors = (targetAttribute) => {
			const sectors = this.chart
				.selectAll('.sector')
			const transitions = []
			sectors.each((d, i, nodes) => {
				const [initialStart, initialEnd] = d.current
				const [targetStart, targetEnd] = d[targetAttribute] ?? [this.startAngle, this.startAngle]
				const interpolateStart = d3.interpolateNumber(
					initialStart,
					targetStart,
				);
				const interpolateEnd = d3.interpolateNumber(
					initialEnd,
					targetEnd,
				);

				const transition = d3.select(nodes[i])
					.interrupt()
					.transition()
					.duration(this.duration)
				transitions.push(
					transition
						.end()
				)
				transition
					.attrTween('d', () => t => {
						const start = interpolateStart(t);
						const end = interpolateEnd(t);
						const midAngle = (start + end) / 2;

						const centroid = this.arcs.centroid({
							...d,
							startAngle: start,
							endAngle: end
						});
						const showLabel = total > 0 &&
							d.toValue / total >= this.labelVisibilityThreshold
						labels
							.filter(label => label.id === d.id)
							.style('display', showLabel ? null : 'none')
							.attr('dx', centroid[0] * 1)
							.attr('dy', centroid[1] * 1.2)

						d.current = [start, end]

						return this.arcs({
							...d,
							startAngle: start,
							endAngle: Math.max(
								end,
								start,// + this.minVisualAngle
							)
						});
					})
			});
			return Promise.all(transitions)
		};

		const transitions = animateSectors("resized").then(()=>{
			if (!reorder) return;
			if (this.updateNumber != currentUpdate) return
			sectors
				.filter(d => d.reordered === undefined)
				.remove();
			labels
				.filter(d => d.reordered === undefined)
				.remove();
			const exiting = sectorData.filter(d => d.reordered === undefined);

			animateSectors("reordered")
				.catch((e)=>{
					console.log(`Interrumpted Reorder`, e)
				})
		}).catch((e)=>{
			console.log(`Interrumpted Resize`, e)
		})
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
