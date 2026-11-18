'use strict';

import m from 'mithril';
import _ from './translate';
import * as d3 from 'd3';
import Revote from './revote.js';

var thresholdLabelOffset = 200;
var priceLabelOffset = 250;

var votes = function(v) { return d3.format(',.0f')(v).replace(/,/gi,'.');};

function getProps(vn) {
	return {
		...vn.attrs,
		poll: Revote.scenario()
	};
}

// TODO: left should be computed from axis width
var margin = { left: 70, top: 48, bottom: 24, right: 24 };
var barwidth = 24;

const DHondtPriceBar = {};
DHondtPriceBar.view = function(vn) {
	var props = getProps(vn)
	var poll = props.poll;
	var element = vn.dom
	var width = element?element.scrollWidth:500;
	var height = element?element.scrollHeight:400;
	var parentWidth = element?element.getParent().scrollWidth:400;
	return m('.dhondtbars',m('svg', {
		width: parentWidth,
		height: margin.top + margin.bottom + barwidth*(poll?.options.length ?? 0),
		//height: parentHeight,
		//'viewBox': '0 0 '+width+' '+height,
		//'preserveAspectRatio': 'xMidYMid meet'
	}));
};
DHondtPriceBar.oninit = function(vn) {
	Revote.subscribe(function() {
		vn.state.d3?.updateData(vn.dom, getProps(vn));
	})
	window.addEventListener('resize', function() {
		//console.log("onresize");
		vn.state.d3?.updateData(vn.dom, getProps(vn));
	});
};
DHondtPriceBar.onupdate = function(vn) {
	//console.log("updating");
	vn.state.d3?.updateData(vn.dom, getProps(vn));
};
DHondtPriceBar.oncreate = function(vn) {
	var element = vn.dom
	vn.state.d3 = new DHondtPriceBarD3(element, getProps(vn))
};

class DHondtPriceBarD3 {
	constructor(element, props) {
		var state = this;
		var poll = Revote.scenario();
		var bbox = element.getBoundingClientRect();
		var height = element.scrollHeight - margin.top - margin.bottom;
		var width = element.scrollWidth - margin.left -margin.right;

		var svg = d3.select(element).select('svg');

		var maxSeats = Math.max.apply(null, poll?.candidatures
			.map(function(c) { return c.seats; })
		);
		var shownVotes = (poll?.census??1000000) / 2;
		var seatPrice = poll?.seatPrice??100000
		var threshold = poll?.threshold ?? 0.03

		state.chart = svg.append('g')
			.attr('class', 'chart')
			.attr('transform', 'translate('+margin.left+' '+margin.top+')')
			;

		state.optionsScale = d3.scaleBand()
			.range([0, height])
			.domain(poll?.options
				//.sort(function(a,b) {return b.votes-a.votes;})
				.map(function(o) {return o.id;}) ?? []
			)
			;
		state.optionAxis = d3.axisLeft()
			.scale(state.optionsScale)
			.tickFormat(function(optionId) {
				var option = Revote.optionById(optionId);
				return Revote.shortName(option);
			})
			;
		state.chart.append('g')
			.attr('class', 'y axis')
			.call(state.optionAxis)
			;

		state.voteScale = d3.scaleLinear()
			.range([0, width])
			.domain([0,shownVotes])
			;
		state.voteAxis = d3.axisBottom()
			.scale(state.voteScale)
			;
		state.chart.append('g')
			.attr('class', 'x axis')
			.attr('transform', 'translate(0,'+height+')')
			.call(state.voteAxis)
			;

		state.chart.append('g')
			.attr('class', 'bars');

		state.seatScale = d3.scaleLinear()
			.range([0,width])
			.domain([0,shownVotes/seatPrice])
			;
		state.seatGrid = d3.axisTop()
			.scale(state.seatScale)
			.tickValues(d3.range(1,maxSeats+3,1))
			.tickSize(-height, 0, 0)
			;
		state.chart.append("g")
			.attr("class", "grid seats")
			.attr("transform", "translate(0,0)")
			.attr('stroke', 'green')
			.call(state.seatGrid)
			;

		state.votesGrid = d3.axisTop()
			.scale(state.voteScale)
			.tickSize(-height-margin.top/2, 0, 0)
			;
		state.chart.append("g")
			.attr("class", "grid votes")
			.attr("transform", "translate(0," + -margin.top/2 + ")")
			.call(state.votesGrid)
			;

		state.thresholdLine = state.chart.append('line')
			.attr('class', 'threshold')
			.attr('y1',0)
			.attr('y2',height)
			.attr('x1',state.voteScale(threshold))
			.attr('x2',state.voteScale(threshold))
			;

		function voteLabel(cssclass, label, yoffset, nvotes) {
			var group = state.chart.append('g')
				.attr('class', 'label '+cssclass)
				.attr('transform','translate('
					+state.voteScale(nvotes)+' '
					+yoffset+') ')
			group
				.append('text')
				.attr('class', 'shadow')
				.attr('dx', 10)
				.attr('dy', 0)
				.text(label+votes(nvotes))
				;
			group
				.append('text')
				.attr('dx', 10)
				.text(label+votes(nvotes))
				;
			group
				.append('circle')
				.attr('cx', 0)
				.attr('cy', 20)
				.attr('r', 2)
				;
			group
				.append('line')
				.attr('x1', 0)
				.attr('x2', 30)
				.attr('y1', 20)
				.attr('y2', 5)
				;

			group.update = function(newnvotes) {
				group
					.transition()
					.attr('transform','translate('+state.voteScale(newnvotes)+' '+yoffset+') ')
					.selectAll('text')
						.text(label+votes(newnvotes))
					;
			}
			return group;
		}
		state.thresholdLabel = voteLabel('threshold', _("Threshold: "), thresholdLabelOffset, threshold);
		state.priceLabel = voteLabel('price', _("Seat price: "), priceLabelOffset, seatPrice);
		state.updateData(element, props);
	}

	updateData(element, props) {
		var state = this
		var poll = Revote.scenario();
		if (poll === undefined) return

		var width = element.scrollWidth - margin.left -margin.right;
		var height = element.scrollHeight - margin.top - margin.bottom;
		var shownVotes = (poll?.census??1000000) / 2;
		var maxSeats = Math.max.apply(null, poll.candidatures
			.map(function(c) { return c.seats; })
		);

		state.voteScale
			.domain([0,shownVotes])
			.range([0, width])
			;
		state.seatScale
			.domain([0,shownVotes/poll.seatPrice])
			.range([0,width])
			;
		state.optionsScale
			.range([0, height])
			.domain(poll.options
				//.sort(function(a,b) {return b.votes-a.votes;})
				.map(function(o) {return o.id;})
			)
			;
		state.thresholdLine.transition()
			.attr('y2',height)
			.attr('x1',state.voteScale(poll.threshold))
			.attr('x2',state.voteScale(poll.threshold))
			;
		state.seatGrid
			.tickValues(d3.range(1,shownVotes/poll.seatPrice,1))
			.tickSize(-height, 0, 0);
		state.chart.select('.grid.seats')
			.transition()
				.call(state.seatGrid)
			;
		state.votesGrid
			.tickSize(-height-margin.top/2, 0, 0);
		state.chart.select('.grid.votes')
			.transition()
				.call(state.votesGrid)
			;
		state.chart.select('.x.axis')
			.transition()
			.attr('transform', 'translate(0,'+height+')')
			.call(state.voteAxis)
			;
		state.chart.select('.y.axis')
			.transition()
				.call(state.optionAxis)
			;


		var tooltip = d3.select("body").append("div")
			.attr("class", "tooltip")
			.style("opacity", 0);

		function fullbar(bar) {
			bar
				.attr('y', (s) => state.optionsScale(s.id))
				.attr('height', state.optionsScale.bandwidth())
				.attr('x', (s) => state.voteScale(0))
				.attr('width', (s) => state.voteScale(s.seats===undefined?0:s.seats*poll.seatPrice))
				.attr('fill', (s) => Revote.color(s.id))
			;
			return bar;
		}
		function remainderbar(bar) {
			bar
				.attr('y', (s) => state.optionsScale(s.id)+1)
				.attr('height', state.optionsScale.bandwidth()-2)
				.attr('x', (s) => state.voteScale(s.seats!==undefined?s.seats*poll.seatPrice:0))
				.attr('width', (s) => state.voteScale(s.votes-(s.seats!==undefined?s.seats*poll.seatPrice:0)))
				.attr('fill', (s) => Revote.color(s.id))
				.attr('fill-opacity', 0.4)
				.attr('stroke', (s) => Revote.color(s.id))
				.attr('stroke-width', 2)
			;
			return bar;
		}
		function barevents(bar) {
			bar
				.on('click', function(d,i) {
					//console.log("Selected origin:", poll.options[i].id);
					props.onoptionclicked && props.onoptionclicked(i);
					d3.event.preventDefault();
				})
				.on('contextmenu', function(d,i) {
					//console.log("Selected target:", poll.options[i].id);
					props.onoptioncontext && props.onoptioncontext(i);
					d3.event.preventDefault();
				})
				.on("mouseover", function(d,i) {
					tooltip.transition()
						.duration(200)
						.style("opacity", .9);
					tooltip.text(Revote.optionDescription(i))
						.style("left", (d3.event.pageX+28) + "px")
						.style("top", (d3.event.pageY-28) + "px")
						;
				})
				.on("mouseout", function(d) {
					tooltip.transition()
						.duration(500)
						.style("opacity", 0)
						;
				})
			;
			return bar;
		}

		var fullbars = state.chart.select('.bars')
			.selectAll('.fullbar')
			.data(poll.options)
			;
		fullbars
			.transition()
			.call(fullbar)
			;
		fullbars
			.enter()
			.append("rect")
				.attr('class','fullbar')
				.call(fullbar)
				.call(barevents)
			.exit().remove()
			;
		var reminders = state.chart.select('.bars')
			.selectAll('.remainderbar')
			.data(poll.options)
			;
		reminders
			.transition()
			.call(remainderbar)
			;
		reminders
			.enter()
			.append("rect")
				.attr('class','remainderbar')
				.call(remainderbar)
				.call(barevents)
			;
		reminders.exit().remove();

		state.thresholdLabel.update(poll.threshold);
		state.priceLabel.update(poll.seatPrice);
	}
};

export default DHondtPriceBar;

// vim: noet ts=4 sw=4
