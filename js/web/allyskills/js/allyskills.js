/*
 * Copyright (C) 2026 Forge Hammer & Arklur
 * See LICENSE.md for full license details.
 */

/**
 * The "Skills" tab of the ally window (Main.Allies): every ally with its skill at each rarity, unlocked or not.
 */
let AllySkills = {

	perCopy: FH.Storage.getItem('AllySkillsPerCopy') === 'true',
	showAll: FH.Storage.getItem('AllySkillsShowAll') === 'true',
	filter: [], // tags, see Filters
	nameFilter: '', // several names are separated by "|"
	rarityFilter: [],
	costView: FH.Storage.getItem('AllySkillsCostView') || 'all', // cost, total or all
	costChartHidden: FH.Storage.getItem('AllySkillsCostChartHidden') === 'true',
	costRange: null, // [from, to], back to every level in a new window

	IconSuffix: {
		battleground: '_gbg',
		guild_expedition: '_gex',
		guild_raids: '_gr'
	},

	// Names of the larger boost icons in /shared/gui/boost/
	BoostIcons: {
		att_boost_attacker: 'attacking_attack',
		def_boost_attacker: 'attacking_defense',
		att_def_boost_attacker: 'attacking_all',
		att_boost_defender: 'defending_attack',
		def_boost_defender: 'defending_defense',
		att_def_boost_defender: 'defending_all',
		att_def_boost_attacker_defender: 'attacking_defending_all'
	},

	// The age of units and goods relative to the building, as in the reward id "goods#each#PreviousEra#1"
	AgeClasses: {
		PreviousEra: 'next_era prev_era',
		NextEra: 'next_era'
	},

	GoodsTags: {
		PreviousEra: 'good_previous',
		NextEra: 'good_next'
	},

	PlaceNames: {
		battleground: 'Boxes.General.Guild_Battlegrounds.short',
		guild_expedition: 'Boxes.General.Guild_Expedition.short',
		guild_raids: 'Boxes.General.Quantum_Incursion.short'
	},

	// The keys are the tags that GetSkills gives to a skill
	Filters: {
		att_boost_attacker: 'Boxes.Productions.att_boost_attacker',
		def_boost_attacker: 'Boxes.Productions.def_boost_attacker',
		att_boost_defender: 'Boxes.Productions.att_boost_defender',
		def_boost_defender: 'Boxes.Productions.def_boost_defender',
		battleground: 'Boxes.General.Guild_Battlegrounds.short',
		guild_expedition: 'Boxes.General.Guild_Expedition.short',
		unit: 'General.Units',
		strategy_points: 'General.ForgePoints',
		good_previous: 'Boxes.Productions.goods_previous',
		good: 'Boxes.Productions.goods_current',
		good_next: 'Boxes.Productions.goods_next',
		ability: 'Boxes.AllySkills.UnitAbility'
	},


	/**
	 * Adds the tabs to the empty ally window. The overview tab is filled by Main.Allies.updateAllyList.
	 */
	BuildTabs: () => {
		FH.HTML.AddCssFile('allyskills');
		AllySkills.costRange = null;

		$('#AllyListBody').html(`<div class="tabs ally-tabs">
			<ul class="horizontal dark-bg">
				<li><a href="#AllyListOverview"><span>${FH.t('Boxes.Castle.Overview')}</span></a></li>
				<li class="tab-allyskills"><a href="#AllySkillsTab"><span>${FH.t('Boxes.AllySkills.TabSkills')}</span></a></li>
				<li class="tab-allycosts"><a href="#AllyCostsTab"><span>${FH.t('Boxes.GreatBuildings.Costs')}</span></a></li>
			</ul>
			<div id="AllyListOverview"></div>
			<div id="AllySkillsTab"></div>
			<div id="AllyCostsTab"></div>
		</div>`);

		$('.ally-tabs').tabslet({active: 1});
		$('.ally-tabs .tab-allyskills').on('_before', AllySkills.Show);
		$('.ally-tabs .tab-allycosts').on('_before', AllySkills.ShowCosts);

		FH.HTML.on('AllyList', 'change', '.ally-filter li input', () => {
			AllySkills.filter = $('.ally-filter li input:checked').get().map(input => input.value);
			AllySkills.ApplyFilter();
		});

		FH.HTML.on('AllyList', 'click', '.ally-filter-clear', () => {
			AllySkills.filter = [];
			$('.ally-filter input').prop('checked', false);
			AllySkills.ApplyFilter();
		});

		FH.HTML.on('AllyList', 'input', '#AllySkillsTab .ally-popup input[type=search]', function () {
			AllySkills.nameFilter = $(this).val();
			AllySkills.ApplyFilter();
		});

		FH.HTML.on('AllyList', 'change', '#AllySkillsTab .ally-popup input[type=checkbox]', () => {
			AllySkills.rarityFilter = $('#AllySkillsTab .ally-popup input:checked').get().map(input => input.value);
			AllySkills.ShowRows();
		});

		FH.HTML.on('AllyList', 'click', '.show-entity', function () {
			Productions.ShowOnMap($(this).data('id'));
		});

		// Only real clicks, because ShowRows sorts the table with a click of its own
		$('#AllyListBody').on('click', (e) => {
			if (!e.originalEvent) return;
			if (!$(e.target).closest('.ally-filter').length) $('#AllySkillsFilter').prop('checked', false);
			$('.ally-popup').hide();
		});

		FH.HTML.on('AllyList', 'click', '.ally-view', function () {
			AllySkills.perCopy = $(this).data('view') === 'copy';
			FH.Storage.setItem('AllySkillsPerCopy', AllySkills.perCopy);
			$('.ally-view').removeClass('btn-active');
			$(this).addClass('btn-active');
			AllySkills.ShowRows();
		});

		FH.HTML.on('AllyList', 'change', '#AllySkillsShowAll', function () {
			AllySkills.showAll = $(this).is(':checked');
			FH.Storage.setItem('AllySkillsShowAll', AllySkills.showAll);
			AllySkills.ShowRows();
		});

		FH.HTML.on('AllyList', 'click', '.ally-cost-view', function () {
			AllySkills.costView = $(this).data('view');
			FH.Storage.setItem('AllySkillsCostView', AllySkills.costView);
			$('.ally-cost-view').removeClass('btn-active');
			$(this).addClass('btn-active');
			AllySkills.ShowCostData();
		});

		FH.HTML.on('AllyList', 'click', '.ally-cost-chart-btn', function () {
			AllySkills.costChartHidden = !AllySkills.costChartHidden;
			FH.Storage.setItem('AllySkillsCostChartHidden', AllySkills.costChartHidden);
			$(this).toggleClass('btn-active', !AllySkills.costChartHidden);
			$('.ally-costs-chart').toggle(!AllySkills.costChartHidden);
			AllySkills.ShowCostChart();
		});

		// The two handles can't pass each other: at least one level stays between them
		FH.HTML.on('AllyList', 'input', '.ally-range input', function () {
			let [from, to] = AllySkills.costRange,
				value = Number(this.value);
			if (this.dataset.end === 'from') this.value = from = Math.min(value, to - 1);
			else this.value = to = Math.max(value, from + 1);
			AllySkills.costRange = [from, to];
			AllySkills.ShowCostData();
		});

		// Where the handles overlap, the one nearer to the mouse goes on top, so that both can still be grabbed
		FH.HTML.on('AllyList', 'pointermove', '.ally-range', function (e) {
			if (e.buttons) return;
			let rect = this.getBoundingClientRect(),
				max = Number($(this).data('max')),
				value = 1 + (e.clientX - rect.left) / rect.width * (max - 1),
				[from, to] = AllySkills.costRange;
			$(this).find('input[data-end=from]').css('z-index', Math.abs(value - from) < Math.abs(value - to) ? 3 : 1);
		});
	},


	/**
	 * Called when the game changed something about the allies.
	 */
	Update: () => {
		if ($('.ally-tabs .tab-allyskills').hasClass('active')) AllySkills.ShowRows();
	},


	Show: () => {
		let count = Object.keys(FH.Main.Allies.meta || {}).length;

		let h = `<div class="ally-skills-bar sticky dark-bg p5 flex itemscenter">
			<div class="dropdown ally-filter">
				<input type="checkbox" class="dropdown-checkbox" id="AllySkillsFilter">
				<label class="dropdown-label game-cursor" for="AllySkillsFilter"></label>
				<span class="arrow"></span>
				<ul>
					<li class="ally-filter-clear game-cursor">${FH.t('Boxes.AllySkills.AllSkills')}</li>`;
		for (let [tag, name] of Object.entries(AllySkills.Filters)) {
			h += `<li><label class="game-cursor"><input type="checkbox" value="${tag}" ${AllySkills.filter.includes(tag) ? 'checked' : ''}>${AllySkills.FilterIcon(tag)}${FH.t(name)}</label></li>`;
		}
		h += `</ul>
			</div>
			<div class="btn-group">
				<button class="btn btn-slim ally-view ${AllySkills.perCopy ? '' : 'btn-active'}" data-view="ally">${FH.t('Boxes.AllySkills.PerAlly')}</button>
				<button class="btn btn-slim ally-view ${AllySkills.perCopy ? 'btn-active' : ''}" data-view="copy">${FH.t('Boxes.AllySkills.PerCopy')}</button>
			</div>
			<label class="game-cursor"><input type="checkbox" id="AllySkillsShowAll" ${AllySkills.showAll ? 'checked' : ''}>
				${FH.helper.str.Replacer(FH.t('Boxes.AllySkills.ShowAll'), {count: count})}</label>
			<div class="ally-view-desc text-smaller"></div>
		</div>
		<div id="AllySkillsTable"></div>`;

		$('#AllySkillsTab').html(h);
		AllySkills.ShowTable();
		AllySkills.ShowRows();

		// The table header sticks right below the bar, which gets higher when it wraps in a narrow window
		let bar = $('.ally-skills-bar')[0];
		new ResizeObserver(() => bar.parentElement?.style.setProperty('--bar-height', Math.floor(bar.getBoundingClientRect().height) + 'px')).observe(bar);
	},


	/**
	 * The "Costs" tab: Heroic Scrolls per level, ten levels a row, with a line chart above. The bar picks what to show (cost, running
	 *   total or both) and the range of levels.
	 * Every ally has the same table so far, so the first one stands for all.
	 */
	ShowCosts: () => {
		let max = Math.max(2, ...Object.keys(AllySkills.CostTable()).map(Number)),
			[from, to] = AllySkills.costRange || [1, max],
			views = {cost: 'Boxes.GreatBuildings.Costs', total: 'General.Total', all: 'Boxes.OwnpartCalculator.All'},
			slider = (end, value) => `<input type="range" min="1" max="${max}" value="${value}" data-end="${end}">`;

		to = Math.min(to, max);
		from = Math.min(from, to - 1);
		AllySkills.costRange = [from, to];

		$('#AllyCostsTab').html(`<div class="ally-costs-bar dark-bg p5 flex itemscenter">
				${srcLinks.icons('historical_allies_train_manual_1')} <b>${FH.t('Boxes.GreatBuildings.Costs')}</b>
				<div class="btn-group">${Object.entries(views).map(([view, key]) =>
					`<button class="btn btn-slim ally-cost-view ${view === AllySkills.costView ? 'btn-active' : ''}" data-view="${view}">${FH.t(key)}</button>`).join('')}</div>
				<span>${FH.t('Boxes.AllyList.Level')}</span>
				<div class="ally-range" data-max="${max}"><div class="ally-range-track"></div>${slider('from', from)}${slider('to', to)}</div>
				<span class="ally-range-label"></span>
				<button class="btn btn-slim ally-cost-chart-btn ${AllySkills.costChartHidden ? '' : 'btn-active'}">${FH.t('XPlan.Compare.Chart')}</button>
			</div>
			<div class="ally-costs-chart" ${AllySkills.costChartHidden ? 'style="display: none"' : ''}><canvas></canvas></div>
			<table class="foe-table ally-costs no-hover"></table>`);

		AllySkills.ShowCostData();
	},


	CostTable: () => Object.values(FH.Main.Allies.meta || {})[0]?.levelUpCosts || {},


	/**
	 * Table and chart for the chosen range: from level "from" to "to", so the first level shown is from + 1. The running total starts
	 *   there too; the cell's tooltip also has the total from level 1.
	 */
	ShowCostData: () => {
		let costs = AllySkills.CostTable(),
			[from, to] = AllySkills.costRange,
			max = Number($('.ally-range').data('max')),
			view = AllySkills.costView,
			level = FH.t('Boxes.AllyList.Level'),
			format = FH.HTML.Format,
			cost = (lvl) => costs[lvl]?.resources?.historical_allies_train_manual_1 || 0,
			percent = (lvl) => (lvl - 1) / (max - 1) * 100,
			fromStart = 0,
			total = 0,
			data = {levels: [], perLevel: [], running: []},
			h = `<thead><tr><th>${level}</th>`;

		for (let lvl = 1; lvl <= from; lvl++) fromStart += cost(lvl);

		$('.ally-range-label').text(`${from} → ${to}`);
		$('.ally-range-track').css('background', `linear-gradient(to right, var(--bg-dark) ${percent(from)}%, var(--success) ${percent(from)}%,
			var(--success) ${percent(to)}%, var(--bg-dark) ${percent(to)}%)`);

		for (let i = 1; i <= 10; i++) h += `<th class="text-center">+${i}</th>`;
		h += '<th class="text-center">Σ</th></tr></thead><tbody>';

		for (let row = Math.floor(from / 10) * 10; row < to; row += 10) {
			let sum = 0;
			h += `<tr><td class="text-bold">${row}</td>`;
			for (let lvl = row + 1; lvl <= row + 10; lvl++) {
				if (lvl <= from || lvl > to) {
					h += '<td></td>';
					continue;
				}
				let c = cost(lvl);
				total += c;
				fromStart += c;
				sum += c;
				data.levels.push(lvl);
				data.perLevel.push(c);
				data.running.push(total);

				let content = {
					cost: `<b>${format(c)}</b>`,
					total: `<b>${format(total)}</b>`,
					all: `<b>${format(c)}</b><div class="text-smaller text-muted">${format(total)}</div>`
				};
				h += `<td class="text-center helperTT" data-callback_tt="allyCost" data-level="${lvl}" data-from="${from}" data-cost="${c}"
					data-total="${total}" data-from-start="${fromStart}">${content[view]}</td>`;
			}
			h += `<td class="text-center text-bold">${format(sum)}</td></tr>`;
		}
		$('#AllyCostsTab .ally-costs').html(h + '</tbody>');

		AllySkills.costData = data;
		AllySkills.ShowCostChart();
	},


	/**
	 * Cost and running total as lines, every tenth level marked with its value. With both lines the total gets its own axis on the
	 *   right, otherwise the cost line would lie flat at the bottom.
	 */
	ShowCostChart: async () => {
		AllySkills.CostChart?.destroy();
		AllySkills.CostChart = null;
		if (AllySkills.costChartHidden) return;

		await FH.helper.loadChartJS();
		let canvas = $('#AllyCostsTab canvas')[0];
		if (!canvas || AllySkills.costChartHidden) return;
		// Another call may have drawn while this one waited for Chart.js
		AllySkills.CostChart?.destroy();

		let {levels, perLevel, running} = AllySkills.costData,
			view = AllySkills.costView,
			both = view === 'all',
			css = getComputedStyle(document.documentElement),
			green = css.getPropertyValue('--success').trim() || '#95c567',
			blue = css.getPropertyValue('--info-blue').trim() || '#5cb1f6',
			tenth = (i) => levels[i] % 10 === 0,
			line = (label, data, color, axis) => ({
				label, data, yAxisID: axis,
				borderColor: color,
				backgroundColor: color,
				borderWidth: 2,
				pointRadius: (ctx) => tenth(ctx.dataIndex) ? 4 : 0,
				pointHoverRadius: 5
			}),
			datasets = [],
			scales = {
				x: {ticks: {color: '#ccc', autoSkip: false, maxRotation: 0, callback: (value, i) => tenth(i) || (i === 0 && levels[0] % 10 < 7) ? levels[i] : ''},
					grid: {color: (ctx) => tenth(ctx.index) ? 'rgba(255, 255, 255, 0.15)' : 'transparent'}},
				y: {beginAtZero: true, ticks: {color: both ? green : '#ccc'}, grid: {color: 'rgba(255, 255, 255, 0.08)'}}
			};

		if (view !== 'total') datasets.push(line(FH.t('Boxes.GreatBuildings.Costs'), perLevel, green, 'y'));
		if (view !== 'cost') datasets.push(line(FH.t('General.Total'), running, blue, both ? 'y1' : 'y'));
		if (both) scales.y1 = {position: 'right', beginAtZero: true, ticks: {color: blue}, grid: {drawOnChartArea: false}};

		AllySkills.CostChart = new Chart(canvas, {
			type: 'line',
			data: {labels: levels, datasets},
			options: {
				animation: false,
				responsive: true,
				maintainAspectRatio: false,
				layout: {padding: {top: 16, right: 16}},
				interaction: {mode: 'index', intersect: false},
				plugins: {
					legend: {display: false},
					tooltip: {callbacks: {
						title: (items) => `${FH.t('Boxes.AllyList.Level')} ${items[0].label}`,
						label: (ctx) => `${ctx.dataset.label}: ${FH.HTML.Format(ctx.parsed.y)}`
					}}
				},
				scales
			},
			// The value next to every tenth level, without a label plugin
			plugins: [{
				id: 'allyCostMarks',
				afterDatasetsDraw: (chart) => {
					let ctx = chart.ctx;
					ctx.save();
					ctx.fillStyle = '#ccc';
					ctx.font = '11px sans-serif';
					ctx.textAlign = 'center';
					chart.data.datasets.forEach((dataset, d) => chart.getDatasetMeta(d).data.forEach((point, i) => {
						if (tenth(i)) ctx.fillText(FH.HTML.Format(dataset.data[i]), point.x, point.y - 8);
					}));
					ctx.restore();
				}
			}]
		});
	},


	/**
	 * The table without its rows. It is built only once, so that an open filter popup survives when the rows change.
	 */
	ShowTable: () => {
		let Allies = FH.Main.Allies;

		let h = `<table class="foe-table">
			<thead class="sticky"><tr class="sorter-header">
				<th class="no-sort col-portrait"></th>
				<th class="col-name" data-type="ally-skills">${FH.t('Boxes.AllyList.Ally')} ${AllySkills.NamePopup(AllySkills.nameFilter)}</th>
				<th class="is-number col-rarity" data-type="ally-skills">${FH.t('Boxes.AllySkills.Rarity')} ${AllySkills.RarityPopup(AllySkills.rarityFilter)}</th>
				<th class="is-number col-level" data-type="ally-skills">${FH.t('Boxes.AllyList.Level')}</th>`;
		for (let rarity of Allies.rarityOrder) {
			h += `<th class="is-number text-center col-skill" data-type="ally-skills" title="${FH.HTML.escapeHtml(Allies.rarities[rarity].name)}">${Allies.rarityStars(rarity)}</th>`;
		}
		h += `</tr></thead><tbody class="ally-skills"></tbody></table>`;

		$('#AllySkillsTable').html(h);
		let $table = $('#AllySkillsTable table');
		AllySkills.BindPopups($table);
		$table.tableSorter();
	},


	// A filter button for a table header, with the popup that it opens
	Popup: (column, content) => `<button type="button" class="btn btn-round ally-popup-btn" data-column="${column}" title="${FH.t('Boxes.Infobox.Filter')}">▾</button>
		<div class="ally-popup">${content}</div>`,


	// The name and rarity popups are also used by the overview tab, which has its own selection
	NamePopup: (search) => AllySkills.Popup('name',
		`<input type="search" size="25" value="${FH.HTML.escapeHtml(search)}" placeholder="${FH.t('General.Search')}: arthur|merlin">`),


	// Several names are separated by "|"
	SearchTerms: (search) => search.toLowerCase().split('|').map(name => name.trim()).filter(Boolean),


	RarityPopup: (selected) => {
		let Allies = FH.Main.Allies;
		return AllySkills.Popup('rarity', Allies.rarityOrder.map(rarity => `<label class="game-cursor">
			<span><input type="checkbox" value="${rarity}" ${selected.includes(rarity) ? 'checked' : ''}></span>
			<span>${FH.HTML.escapeHtml(Allies.rarities[rarity].name)}</span>
			<span>${Allies.rarityStars(rarity)}</span></label>`).join(''));
	},


	/**
	 * Has to be called before tableSorter, so that a click on a filter doesn't sort the table.
	 */
	BindPopups: ($table) => {
		$table.on('click', '.ally-popup-btn', function (e) {
			e.stopImmediatePropagation();
			let $popup = $(this).next('.ally-popup'),
				wasOpen = $popup.is(':visible');
			$('.ally-popup').hide();
			$('#AllySkillsFilter').prop('checked', false);
			if (!wasOpen) $popup.show().find('input[type=search]').trigger('focus');
		});
		$table.on('click', '.ally-popup', (e) => e.stopImmediatePropagation());
	},


	ShowRows: () => {
		let Allies = FH.Main.Allies,
			h = '';

		$('.ally-view-desc').text(FH.t(AllySkills.perCopy ? 'Boxes.AllySkills.PerCopyDesc' : 'Boxes.AllySkills.PerAllyDesc'));

		for (let row of AllySkills.GetRows()) {
			let owned = row.copies.length > 0,
				unlocked = Allies.rarityOrder.indexOf(row.rarity),
				level = row.level || 1,
				tooltip = `class="helperTT" data-callback_tt="allyCopies" data-ally="${row.allyId}"`;

			h += `<tr class="${owned ? '' : 'not-owned'}" data-name="${FH.HTML.escapeHtml(row.name.toLowerCase())}">
				<td ${tooltip}><img class="ally-portrait" src="${srcLinks.get(`/historical_allies/portraits/historical_allies_portrait_ally_${row.allyId}.png`, true)}" alt=""></td>
				<td ${tooltip} data-text="${FH.helper.str.cleanup(row.name)}">${FH.HTML.escapeHtml(row.name)}<div class="text-smaller">${AllySkills.SubLine(row)}</div></td>
				<td class="wsnw" data-number="${unlocked}">${Allies.rarityStars(row.rarity) || '-'}</td>
				<td data-number="${row.level || 0}">${row.level || '-'}</td>`;

			Allies.rarityOrder.forEach((rarity, i) => {
				let skills = AllySkills.GetSkills(row.allyId, rarity, level, row.era),
					state = owned && i <= unlocked ? 'unlocked' : (owned && i === unlocked + 1 ? 'locked next' : 'locked');

				h += `<td class="text-center" data-number="${skills[0]?.number || 0}">`;
				for (let skill of skills) {
					h += `<div class="ally-skill ${state} helperTT" data-callback_tt="allySkill" data-tags="${skill.tags.join(' ')}"
						data-ally="${row.allyId}" data-rarity="${rarity}" data-level="${level}" data-era="${row.era}"
						${state === 'locked next' ? `data-from="${row.rarity}"` : ''}>${skill.icon} ${skill.number}</div>`;
				}
				h += '</td>';
			});
			h += '</tr>';
		}
		$('#AllySkillsTable tbody').html(h);

		// Every click turns the direction around, so the second one brings the earlier order back
		$('#AllySkillsTable th.ascending, #AllySkillsTable th.descending').trigger('click').trigger('click');

		AllySkills.ApplyFilter();
	},


	/**
	 * Hides the allies with another name or without a matching skill. Works on the finished rows, so that their order stays.
	 */
	ApplyFilter: () => {
		let names = AllySkills.filter.map(tag => FH.t(AllySkills.Filters[tag])),
			icons = AllySkills.filter.map(AllySkills.FilterIcon).join(''),
			searched = AllySkills.SearchTerms(AllySkills.nameFilter);
		$('.ally-filter .dropdown-label')
			.html(icons + (names.length > 1 ? '' : names[0] || FH.t('Boxes.AllySkills.AllSkills')))
			.attr('title', names.join(', '));
		$('#AllySkillsTable .ally-popup-btn[data-column=name]').toggleClass('btn-active', searched.length > 0);
		$('#AllySkillsTable .ally-popup-btn[data-column=rarity]').toggleClass('btn-active', AllySkills.rarityFilter.length > 0);

		$('#AllySkillsTable tbody tr').each(function () {
			let found = false;
			$(this).find('.ally-skill').each(function () {
				let match = AllySkills.Matches(this.dataset.tags.split(' '));
				$(this).toggleClass('no-match', !match);
				found = found || match;
			});
			$(this).toggle(found && (!searched.length || searched.some(name => this.dataset.name.includes(name))));
		});
	},


	/**
	 * One of the selected kinds and one of the selected places (GBG, GE) has to fit. A place doesn't exclude a selected production,
	 * because productions have no place.
	 */
	Matches: (tags) => {
		let isPlace = (tag) => tag in AllySkills.PlaceNames,
			places = AllySkills.filter.filter(isPlace),
			kinds = AllySkills.filter.filter(tag => !isPlace(tag)),
			hasPlace = tags.includes('all') || tags.some(isPlace);

		if (kinds.length && !kinds.some(tag => tags.includes(tag))) return false;
		return !places.length || places.some(tag => tags.includes(tag)) || (kinds.length > 0 && !hasPlace);
	},


	AllyName: (allyId) => FH.Main.Allies.meta?.[allyId]?.name || allyId,


	/**
	 * Every ally that the player owns, the best one (rarity, then level) first.
	 */
	GetCopies: () => {
		let rank = (copy) => FH.Main.Allies.rarityOrder.indexOf(copy.rarity);

		return Object.values(FH.Main.Allies.allyList || {}).map(a => ({
			allyId: a.allyId,
			name: AllySkills.AllyName(a.allyId),
			rarity: a.rarity.value,
			level: a.level,
			entityId: a.mapEntityId,
			era: AllySkills.GetEra(a.mapEntityId)
		})).sort((a, b) => rank(b) - rank(a) || b.level - a.level || a.name.localeCompare(b.name));
	},


	/**
	 * One row per copy or per ally, only with the selected rarities. "copies" has all copies of the ally, whatever the filter is.
	 */
	GetRows: () => {
		let Allies = FH.Main.Allies,
			name = AllySkills.AllyName,
			allies = {},
			rows = [];

		for (let copy of AllySkills.GetCopies()) {
			let copies = allies[copy.allyId] ||= [];
			copies.push(copy);
			if (AllySkills.rarityFilter.length && !AllySkills.rarityFilter.includes(copy.rarity)) continue;
			if (AllySkills.perCopy || !rows.some(row => row.allyId === copy.allyId)) rows.push({...copy, copies: copies});
		}

		// An ally that isn't owned has no rarity
		if (AllySkills.showAll && !AllySkills.rarityFilter.length) {
			let fragments = AllySkills.GetFragments();
			rows = rows.concat(Object.keys(Allies.meta || {})
				.filter(allyId => !allies[allyId])
				.map(allyId => ({allyId, name: name(allyId), rarity: '', level: 0, era: FH.CurrentEra, copies: [], fragments: fragments[allyId]}))
				.sort((a, b) => a.name.localeCompare(b.name)));
		}
		return rows;
	},


	// An ally produces for the era of its building, not for the era of the player
	GetEra: (entityId) => {
		let building = entityId ? FH.Main.CityMapData[entityId] : null;
		return Technologies.InnoEraNames[building?.level] || FH.CurrentEra;
	},


	GetFragments: () => {
		let fragments = {};
		for (let item of Object.values(FH.Main.Inventory || {})) {
			let reward = item?.item?.reward, ally = reward?.assembledReward;
			if (ally?.type !== 'ally' || !item.inStock) continue;
			(fragments[ally.subType] ||= []).push({rarity: ally.rarity?.value, amount: item.inStock, needed: reward.requiredAmount});
		}
		return fragments;
	},


	FragmentText: (fragments = []) => fragments
		.map(f => `<span class="ally-amount ally-fragments">${srcLinks.icons('icon_tooltip_fragment')} ${f.amount}/${f.needed} ${FH.Main.Allies.rarityStars(f.rarity)}</span>`)
		.join(''),


	BuildingName: (copy) => {
		let building = FH.Main.CityEntities[FH.Main.CityMapData[copy.entityId]?.cityentity_id];
		return building ? FH.HTML.escapeHtml(building.name) : `<i>${FH.t('Boxes.AllySkills.NotPlaced')}</i>`;
	},


	/**
	 * The small line under the name: the number of copies per rarity, the building of a single copy, or the fragments.
	 */
	SubLine: (row) => {
		if (!row.copies.length) return AllySkills.FragmentText(row.fragments);
		if (AllySkills.perCopy) {
			if (!row.entityId) return AllySkills.BuildingName(row);
			return `<span class="helperTT" data-id="${row.entityId}" data-era="${row.era}" data-callback_tt="building">${AllySkills.BuildingName(row)}</span>
				<img class="show-entity clickable" data-id="${row.entityId}" src="${FH.extUrl}images/hud/open-eye.png" alt="">`;
		}

		let amounts = {};
		for (let copy of row.copies) amounts[copy.rarity] = (amounts[copy.rarity] || 0) + 1;
		return Object.entries(amounts).map(([rarity, n]) => `<span class="ally-amount">${n}x ${FH.Main.Allies.rarityStars(rarity)}</span>`).join('');
	},


	// The icons in /shared/icons/ have only 24px, so a larger file is used if the game has it
	Icon: (largeFile, name) => srcLinks.FileList?.[largeFile] ? `<img src="${srcLinks.get(largeFile, true)}" alt="">` : srcLinks.icons(name),


	BoostIcon: (type, place) => {
		let suffix = AllySkills.IconSuffix[place] || '';
		return AllySkills.Icon(`/shared/gui/boost/boost_icon_bonus_${AllySkills.BoostIcons[type]}${suffix}.png`, type + suffix);
	},


	UnitIcon: (name) => AllySkills.Icon(`/historical_allies/boost_icons/${name}.png`, name),


	// The game has the goods of the previous and the next age only in 24px, so the arrow is added to the large icon
	GoodsIcon: (age) => `<span class="${AllySkills.AgeClasses[age] || ''}">${AllySkills.Icon('/shared/icons/goods_large/random_goods.png', 'random_goods')}</span>`,


	ForgePointsIcon: () => AllySkills.Icon('/city/gui/great_building_bonus_icons/great_building_bonus_forgepoints.png', 'forgepoints'),


	FilterIcon: (tag) => {
		switch (tag) {
			case 'battleground': return `<img src="${FH.extUrl}js/web/x_img/gbg-green.png" alt="">`;
			case 'guild_expedition': return `<img src="${FH.extUrl}js/web/x_img/ge.png" alt="">`;
			case 'unit': return AllySkills.UnitIcon('units_all');
			case 'ability': return AllySkills.UnitIcon('legend_invincible');
			case 'strategy_points': return AllySkills.ForgePointsIcon();
			case 'good_previous': return AllySkills.GoodsIcon('PreviousEra');
			case 'good': return AllySkills.GoodsIcon();
			case 'good_next': return AllySkills.GoodsIcon('NextEra');
			default: return AllySkills.BoostIcon(tag);
		}
	},


	/**
	 * What an ally gets at one rarity: a boost, a production or a unit ability.
	 *
	 * @returns {{icon: string, number: number, name: string, desc: string, tags: string[]}[]}
	 */
	GetSkills: (allyId, rarity, level, era) => {
		let info = FH.Main.Allies.meta?.[allyId]?.rarityInfo.find(r => r.rarity.value === rarity),
			skills = [];
		if (!info) return skills;

		for (let rarityBoost of info.rarityBoosts || []) {
			let boost = rarityBoost.boost[level];
			if (!boost) continue;

			let types = Boosts.Mapper[boost.type] || [boost.type],
				names = types.map(type => FH.t('Boxes.Productions.' + type)).join(', '),
				place = AllySkills.PlaceNames[boost.targetedFeature];

			skills.push({
				icon: AllySkills.BoostIcon(boost.type, boost.targetedFeature),
				number: boost.value,
				name: `${boost.value}${Boosts.percent(boost.type)} ${names}${place ? ` (${FH.t(place)})` : ''}`,
				desc: '',
				tags: [...types, boost.targetedFeature]
			});
		}

		let production = info.productionRewardData,
			reward = production?.base?.[era],
			amount = production?.levelAmounts?.[level];
		if (reward && amount) {
			let [, unitClass, age] = reward.id.split('#'),
				name = FH.HTML.escapeHtml(production.names?.[era]?.[amount] || amount),
				icon, tag;

			if (reward.type === 'unit') {
				icon = `<span class="${AllySkills.AgeClasses[age] || ''}">${AllySkills.UnitIcon(unitClass)}</span>`;
				tag = 'unit';
			} else if (reward.type === 'good') {
				icon = AllySkills.GoodsIcon(age);
				tag = AllySkills.GoodsTags[age] || 'good';
			} else {
				icon = reward.subType === 'strategy_points' ? AllySkills.ForgePointsIcon() : srcLinks.icons(reward.iconAssetName);
				tag = reward.subType;
			}

			skills.push({
				icon: icon,
				number: amount,
				name: `${name} (${FH.t('Eras.' + Technologies.Eras[era])})`,
				desc: FH.HTML.escapeHtml(reward.description),
				tags: [tag]
			});
		}

		// An empty array if the ally has no ability, otherwise an object with the levels as keys
		for (let bonus of info.limitedBonuses?.[level] || []) {
			let ability = bonus.ability || {},
				desc = [bonus.description, AllySkills.AbilityText(ability)].filter(Boolean);
			skills.push({
				icon: AllySkills.UnitIcon(ability.icon),
				number: bonus.chance,
				name: FH.HTML.escapeHtml(bonus.name),
				desc: desc.map(FH.HTML.escapeHtml).join('<br><br>'),
				tags: ['ability', bonus.battleType]
			});
		}
		return skills;
	},


	/**
	 * The game fills "%s" and "%d" in these texts itself. Only one value is known here, so a text that needs a second one is left out.
	 */
	AbilityText: (ability) => {
		let unit = ['poison', 'rally'].includes(ability.type) ? '%' : '',
			text = (ability.description || '').replace(/%[sd]/, (ability.value ?? '') + unit);
		return text && !/%[sd]/.test(text) ? `${ability.name}: ${text}` : '';
	},


	Tooltip: (e) => {
		let data = e?.currentTarget?.dataset;
		if (!data?.ally) return '';

		let h = '<div class="ally-skill-tt">';
		for (let skill of AllySkills.GetSkills(data.ally, data.rarity, data.level, data.era)) {
			h += `<h2>${skill.icon} ${skill.name}</h2>${skill.desc ? `<p>${skill.desc}</p>` : ''}`;
		}
		h += `<p>${FH.t('Boxes.AllyList.Level')} ${data.level}</p>`;

		// The cost is stored with the rarity that the ally has before the evolution
		if (data.from) {
			let cost = FH.Main.Allies.meta[data.ally].rarityInfo.find(r => r.rarity.value === data.from)?.evolutionCost?.resources || {};
			h += `<div class="p5">${FH.t('Boxes.AllySkills.EvolutionCost')} ${Object.entries(cost).map(([id, n]) => srcLinks.icons(id) + FH.HTML.Format(n)).join(' ')}</div>`;
		}
		return h + '</div>';
	},


	CopiesTooltip: (e) => {
		let allyId = e?.currentTarget?.dataset?.ally;
		if (!allyId) return '';

		let copies = AllySkills.GetCopies().filter(copy => copy.allyId === allyId),
			fragments = AllySkills.FragmentText(AllySkills.GetFragments()[allyId]);

		return `<div class="ally-copies-tt">
			<h2>${FH.HTML.escapeHtml(AllySkills.AllyName(allyId))}</h2>
			<table class="foe-table">${copies.map(copy => `<tr>
				<td>${FH.Main.Allies.rarityStars(copy.rarity)}</td>
				<td class="text-right"><b>${copy.level}</b></td>
				<td>${AllySkills.BuildingName(copy)}</td></tr>`).join('') || `<tr><td><i>${FH.t('Boxes.AllySkills.NotOwned')}</i></td></tr>`}</table>
			${fragments ? `<div class="p5">${fragments}</div>` : ''}
		</div>`;
	},


	// A cell of the "Costs" tab
	CostTooltip: (e) => {
		let cell = e?.currentTarget?.dataset;
		if (!cell?.level) return '';

		let format = FH.HTML.Format,
			total = FH.t('General.Total'),
			rows = [
				[FH.t('Boxes.GreatBuildings.Costs'), cell.cost],
				[`${total} (${cell.from} → ${cell.level})`, cell.total]
			];
		if (cell.from !== '1') rows.push([`${total} (1 → ${cell.level})`, cell.fromStart]);

		return `<div class="ally-copies-tt ally-cost-tt">
			<h2>${FH.t('Boxes.AllyList.Level')} ${cell.level}</h2>
			<table class="foe-table">${rows.map(([label, value]) => `<tr><td>${label}</td>
				<td class="text-right">${srcLinks.icons('historical_allies_train_manual_1')} <b>${format(Number(value))}</b></td></tr>`).join('')}</table>
		</div>`;
	}
};

FH.Tooltips.addCallback('allySkill', AllySkills.Tooltip);
FH.Tooltips.addCallback('allyCopies', AllySkills.CopiesTooltip);
FH.Tooltips.addCallback('allyCost', AllySkills.CostTooltip);
