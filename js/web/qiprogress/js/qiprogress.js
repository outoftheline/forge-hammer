/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
*/

FH.proxy.addHandler('GuildRaidsService', 'getMemberActivityOverview', (data, postData) => {
    QiProgress.HandleQiProgress(data.responseData.rows);
});

FH.proxy.addHandler('GuildRaidsService', 'getState', (data, postData) => {
	QiProgress.SetChampionship(data.responseData.championship);

	QiProgress.GlobalRankingTimeout = setTimeout(()=>{
		if (data.responseData.__class__ == 'GuildRaidsRunningState') 
			QiProgress.CurrentQISeason = data.responseData.endsAt;
		else if (data.responseData.__class__ == 'GuildRaidsPendingState') 
			QiProgress.CurrentQISeason = data.responseData.startsAt - 259200; // 259200 = 3 days
		else if (data.responseData.__class__ == 'GuildRaidsFinishedState') 
			QiProgress.CurrentQISeason = data.responseData.nextStartsAt - 259200;
		
		if (QiProgress.curDateFilter === null || QiProgress.curDateEndFilter === null) {
			QiProgress.curDateFilter = moment.unix(QiProgress.CurrentQISeason).subtract(11, 'd').format('YYYYMMDD')
			QiProgress.curDateEndFilter = moment.unix(QiProgress.CurrentQISeason).format('YYYYMMDD')
		}
	},500)
});

// global ranking: the first page, then the pages the player turns to
FH.proxy.addHandler('RankingService', 'searchRanking', (data, postData) => {
	QiProgress.HandleRanking(data.responseData, true);
});
FH.proxy.addHandler('RankingService', 'getRanking', (data, postData) => {
	QiProgress.HandleRanking(data.responseData);
});

FH.proxy.addHandler('GuildRaidsMapService', 'getOverview', (data, postData) => {
	QiProgress.QiMap = data.responseData;
	if (Discord.WebHooksUrls.length === 0) return;

	FH.HammerBar.setItem({
		id: 'qiwebhook',
		maps: ['guild_raids'],
		content: `<span title="${FH.HTML.Tooltip(FH.t('Boxes.Discord.SendQI'))}"><img src="${FH.extUrl}images/menu/discord.png" style="height:15px" /></span> <span class="fh-icon-settings webhook-settings" title="${FH.HTML.Tooltip(FH.t('Boxes.Discord.WebhookUrl'))}"></span>`,
		class: 'clickable',
		onClick: QiProgress.DiscordClick
	});
});

// update node progress or status
FH.proxy.addWsHandler('GuildRaidsMapService', 'updateNodeCurrentProgress', (data) => {
	let node = QiProgress.QiMap.nodes?.find(x => x.id === data.responseData.nodeId);
	if (node) node.state.currentProgress = data.responseData.currentProgress;
});
FH.proxy.addWsHandler('GuildRaidsMapService', 'updateState', (data) => {
	let state = data.responseData.state;
	let node = QiProgress.QiMap.nodes?.find(x => x.id === state?.nodeId);
	if (!node) return;

	Object.assign(node.state, state);

	if (state.state === 'finished' && !QiProgress.QiMap.choiceNodeRoutes?.length) {
		for (let connection of node.connectedNodes || []) {
			let neighbor = QiProgress.QiMap.nodes.find(x => x.id === connection.targetNodeId);
			if (neighbor?.state.state === 'blocked') neighbor.state.state = 'open';
		}
	}
});

let QiProgress = {
    ProgressListContent: [],
	PrevAction: null,
	PrevActionTimestamp: null,
	NewAction: null,
	NewActionTimestamp: null,
	CurrentQISeason: null, // timestamp of round end
	AllRounds: null,
	ProgressContent: [],
	curDateFilter: null,
	curDateEndFilter: null,
	GlobalRankingTimeout: null,
    NewActionTimestamp: null,
	HistoryView: false,
	ProgressSettings: {
		showOnlyActivePlayers: 0,
	},
	QiMap: {},

	DiscordConfig: {
		icons: {
			'attacking': '🔴',
			'defending': '🔵',
			'regular': ':crossed_swords:',
			'stronghold': ':european_castle:',
			'mini-boss': ':military_helmet:',
			'final-boss': ':crown:',
			'goods': ':bricks: :bricks:',
			'resources': ':coin: :hammer_pick:',
			'finished': ':white_check_mark:',
			'open': ':arrow_right:',
			'blocked': ':lock:',
		},

		armyOrder: ['attacking', 'defending', undefined],

		messages: [
			{
				title: 'Boxes.Discord.QIAvailableNodes',
				filter: node => node.status === 'open',
				line: (node, icons) => `${icons[node.army] || ''} ${icons[node.kind] || ''} ${node.progress}`,
			}, {
				title: 'Boxes.Discord.QIImportantNodes',
				kinds: ['stronghold', 'garrison', 'final-boss'],
				line: (node, icons) => `${icons[node.army]} ${icons[node.status]} ${FH.t('Boxes.Discord.QIType.' + node.kind)}${node.status === 'open' ? ': ' + node.progress : ''}`,
			},
		],
	},

	DiscordClick: (e) => {
		let { webhookIndex, messageIndex } = $(e.target).closest('.custom-option').data() || {};
		let urls = Discord.WebHooksUrls;

		if (webhookIndex !== undefined) {
			FH.Storage.setItem('QiProgress.DiscordWebhook', urls[webhookIndex].url);
			return;
		}

		let webhook = urls.find(x => x.url === FH.Storage.getItem('QiProgress.DiscordWebhook'));

		if (messageIndex !== undefined) {
			let { icons, armyOrder, messages } = QiProgress.DiscordConfig;
			let message = messages[messageIndex];
			let kinds = message.kinds || [];

			let nodes = QiProgress.QiMap.nodes
				.map(({ type, state }) => {
					let current = state.state === 'finished' ? type.requiredProgress : state.currentProgress || 0;

					return {
						kind: type.fightType || type.type,
						army: type.armyType,
						status: state.state,
						progress: current + '/' + type.requiredProgress
					};
				})
				.filter(node => message.kinds ? kinds.includes(node.kind) : message.filter(node))
				.sort((a, b) =>
					armyOrder.indexOf(a.army) - armyOrder.indexOf(b.army)
					|| kinds.indexOf(a.kind) - kinds.indexOf(b.kind)
				);

			let lines = nodes.map(node => message.line(node, icons).replace(/ +/g, ' ').trim());

			Discord.PrepareMessageForSend({
				url: webhook.url,
				message: lines.join('\n'),
				user: FH.Player.Name,
				source: FH.t('Boxes.General.Quantum_Incursion.short')
			});

			FH.HTML.ShowToastMsg({
				show: 'force',
				head: FH.t('General.Success'),
				text: FH.t('Boxes.Discord.MessageSent'),
				type: 'success',
				hideAfter: 2500,
			});
			return;
		}

		if ($('#qiwebhook .custom-select').length > 0) return;

		let headline = 'Boxes.Discord.WebhookUrl', options = '';
		if (!webhook || $(e.target).is('.webhook-settings')) {
			options = urls.map((url, i) => `<span class="custom-option${url === webhook ? ' selected' : ''}" data-webhook-index="${i}">${FH.HTML.escapeHtml(url.name)}</span>`);
		}
		else {
			headline = 'Boxes.Discord.SelectMessage';
			options = QiProgress.DiscordConfig.messages.map((message, i) => `<span class="custom-option" data-message-index="${i}">${FH.t(message.title)}</span>`);
		}

		e.stopPropagation();
		$('#qiwebhook').append(`<span class="custom-select dd-open dd-popup dd-below">
			<span class="custom-options"><b class="custom-headline">${FH.t(headline)}</b>${options.join('')}</span>
		</span>`);
		$(document).one('click', () => $('#qiwebhook .custom-select').remove());
	},

	/**
	 * @returns {Promise<void>}
	 */
	checkForDB: async (playerID) => {
		const DBName = `ForgeHammerDB_Qi_${playerID}`;

		QiProgress.db = new Dexie(DBName);

		QiProgress.db.version(1).stores({
			snapshots: '&[player_id+qiround+time],[qiround+player_id], [date+player_id], qiround',
			history: '&qiround'
		});
		QiProgress.db.version(2).stores({
			guildRanking: '[championship+time], championship'
		});

		LegacyDB.attach(QiProgress.db);

		QiProgress.db.open();
	},


	ShowProgressList: () => {
		QiProgress.CreateBox();
		QiProgress.OpenTab('members');

		if (Settings.GetSetting('ShowQIPlayerInfo') == false) {
			$('#QiProgressList').css({'display': 'none'})
		}

		QiProgress.BuildProgressList(QiProgress.CurrentQISeason);
	},


	BuildProgressList: async (qiRound) => {
		let newRound = false;

		await QiProgress.SetBoxNavigation(qiRound);

		let CurrentSnapshot = await QiProgress.db.snapshots
			.where({
				qiround: QiProgress.CurrentQISeason
			})
			.first();

		if (CurrentSnapshot === undefined) {
			newRound = true;
			// if there is a new round delete previous snapshots
			QiProgress.DeleteOldSnapshots(QiProgress.CurrentQISeason);
		}

		let t = [],
			b = [],
			tA = 0,
			tP = 0,
			histView = false;

		QiProgress.ProgressContent = [];

		QiProgress.ProgressContent.push({
			player_id: 'player_id',
			player: 'player',
			actions: 'actions',
			progress: 'progress',
		});

		if (qiRound && qiRound !== null && qiRound !== QiProgress.CurrentQISeason) {
			let d = await QiProgress.db.history.where({ qiround: qiRound }).toArray();
			QiProgress.qiRound = d[0].participation?.sort(function (a, b) {
				return a.rank - b.rank;
			});
			histView = true;
		}
		else {
			QiProgress.qiRound = QiProgress.NewAction;
		}

		for (let i in QiProgress.qiRound) {
			if (!QiProgress.qiRound.hasOwnProperty(i)) break;

			let playerNew = QiProgress.qiRound[i];

			let newActions = '',
                diffActions = 0,
                newProgress = '',
				diffProgress = 0,
				newProgressClass = '',
				change = false;

			// older snapshot available?
			if (QiProgress.PrevAction !== null && histView === false) {
				let playerOld = QiProgress.PrevAction.find(p => (p['player_id'] === playerNew['player_id']));

				// any data on this player?
				if (playerOld !== undefined) {
					if (playerOld.actions < playerNew.actions) {
						diffActions = playerNew.actions - playerOld.actions
						newActions = ' <small class="text-success">&#8593; ' + FH.HTML.Format(diffActions) + '</small>';
						change = true;
					}
					if (playerOld.progress < playerNew.progress) {
						diffProgress = playerNew.progress - playerOld.progress
						newProgress = ' <small class="text-success">&#8593; ' + diffProgress + '</small>';
						change = true;
					}
				}
			}

			if ((change === true || newRound === true) && QiProgress.HistoryView === false) {
				await QiProgress.UpdateDB('player', { 
						qiRound: QiProgress.CurrentQISeason, 
						player_id: playerNew.player_id, 
						name: playerNew.name, 
						actions: playerNew.actions, 
						progress: playerNew.progress, 
						diffActions: diffActions,
						diffProgress: diffProgress,
						time: moment().unix() 
					});
				updateDetailView = true;
			}

			newProgressClass = change && !newRound ? 'new ' : '';

			tA += playerNew.actions;
			tP += playerNew.progress;

			b.push('<tr data-player="' + playerNew['player_id'] + '" data-qiround="' + qiRound + '" class="' + newProgressClass + (!histView ? 'showdetailview ' : '') + (playerNew['player_id'] === FH.Player.ID ? 'mark-row ' : '') + (change === true ? 'bg-green' : '') + '">');
			b.push('<td style="display:none">' + playerNew.player_id + '</td>');
			b.push('<td class="tdmin">' + (parseInt(i) + 1) + '.</td>');
			b.push('<td class="tdmin"><img src="' + srcLinks.GetPortrait(playerNew.avatar) + '"></td>');
			b.push('<td>' + playerNew.name + '</td>');
			b.push('<td class="text-center" data-number="' + playerNew.actions + '">' + FH.HTML.Format(playerNew.actions) + newActions + '</td>');
			b.push('<td class="text-center" data-number="' + playerNew.progress + '">' + FH.HTML.Format(playerNew.progress) + newProgress + '</td>');
			b.push('</tr>');

			QiProgress.ProgressContent.push({
				player_id: playerNew.player_id,
				player: playerNew.name,
				actions: playerNew.actions,
				progress: playerNew.progress
			})
		}

		t.push('<table id="QiProgressTable" class="foe-table' + (histView === false ? ' chevron-right exportable' : '') + '">');
		t.push('<thead class="sticky">');
		t.push('<tr>');
		t.push('<th style="display:none" data-export="Player_ID"></th>');
		t.push('<th colspan="3" data-export3="Player">' + FH.t('General.Player') + '</th>');
		t.push('<th class="text-center" data-export="Actions">' + FH.t('Boxes.QiProgress.Actions') + '<br> <strong class="text-warning">(' + FH.HTML.Format(tA) + ')</strong></th>');
		t.push('<th class="text-center" data-export="Progress">' + FH.t('Boxes.QiProgress.Progress') + '<br> <strong class="text-warning">(' + FH.HTML.Format(tP) + ')</strong></th>');
		t.push('</tr>');
		t.push('</thead>');

		t.push('<tbody>');
		t.push(b.join(''));
		t.push('</tbody>');

		$('#qiContentWrapper').html(t.join('')).promise().done(function () {

			$('#QiProgressListBody tr.showdetailview').off('click').on('click', function () {
				let player_id = $(this).data('player');
				let qiRound = $(this).data('qiround');

				QiProgress.curDetailViewFilter = { content: 'player', player_id: player_id, qiround: qiRound };

				if ($('#QiProgressDetailView').length === 0) {
					QiProgress.ShowPlayerDetailsBox(QiProgress.curDetailViewFilter);
				}
			});

			$("#QiProgress").on("remove", function () {
				if ($('#QiProgressDetailView').length !== 0) {
					$('#QiProgressDetailView').fadeOut(50, function () {
						$(this).remove();
					});
				}
			});

			// check if member has a new progress
			let newPlayerProgress = $('#QiProgressTable tbody').find('tr.new').length;
			if (newPlayerProgress > 0) {
				$('button#qi_filterProgressList').html('&#8593; ' + newPlayerProgress);
				$('button#qi_filterProgressList').attr("disabled", false);
			}
		});

		if ($('#QiProgressHeader .title').find('.time-diff').length === 0) {
			$('#QiProgressHeader .title').append($('<small />').addClass('time-diff'));
		}

		// es gibt schon einen Snapshot vorher
		if (QiProgress.PrevActionTimestamp !== null) {
			let start = moment.unix(QiProgress.PrevActionTimestamp),
				end = moment.unix(QiProgress.NewActionTimestamp),
				duration = moment.duration(end.diff(start));

			let time = duration.humanize();

			$('.time-diff').text(
				FH.helper.str.Replacer(FH.t('Boxes.GuildFights.LastSnapshot'), { time: time })
			);
		}
	},


	/**
	 * Filters the list for players with new progress
	 */
	ToggleProgressList: (id) => {
		let elem = $('#QiProgressTable > tbody');
		let nelem = elem.find('tr.new');
		let act = $('#' + id).hasClass('filtered') ? 'show' : 'hide';

		if (act === 'hide') {
			if (nelem.length !== 0) {
				let oelem = elem.find('tr:not(.new)');
				QiProgress.ProgressSettings.showOnlyActivePlayers = 1;
				$('#QiProgressTable > thead .text-warning').hide();
				oelem.hide();
				$('#' + id).addClass('filtered btn-green');
			}
		}
		else if (act === 'show') {
			elem.find('tr').show();
			QiProgress.ProgressSettings.showOnlyActivePlayers = 0;
			$('#QiProgressTable > thead .text-warning').show();
			$('#' + id).removeClass('filtered btn-green');
		}
	},

    ShowPlayerDetailsBox: (d) => {
		if ($('#QiProgressPlayerDetails').length === 0) {
			let ptop = null,
				pright = null;

			FH.HTML.Box({
				id: 'QiProgressPlayerDetails',
				title: FH.t('Boxes.QiProgress.SnapshotLog'),
				auto_close: true,
				dragdrop: true,
				minimize: true,
				resize: true,
			    active_maps:"guild_raids"
			});

			if (FH.Storage.getItem('QiProgressPlayerDetailsCords') === null) {
				ptop = $('#QiProgress').length !== 0 ? $('#QiProgress').position().top : 0;
				pright = $('#QiProgress').length !== 0 ? ($('#QiProgress').position().left + $('#QiProgress').width() + 10) : 0;
				$('#QiProgressPlayerDetails').css('top', ptop + 'px').css('left', (pright * 1) + 'px');
			}
		}

		QiProgress.BuildPlayerDetailContent(d);
	},
    
    
    BuildPlayerDetailContent: async (d) => {
		let player_id = d.player_id ? d.player_id : null,
			content = d.content ? d.content : 'player',
			qiround = d.qiround ? d.qiround : QiProgress.CurrentQISeason,
			playerName = null,
			dailyProgress = [],
			detaildata = [],
			h = [];

		if (player_id === null && content === "player") return;

		if (content === "player") {
			detaildata = await QiProgress.db.snapshots.where({ qiround: qiround, player_id: player_id }).toArray();

			playerName = detaildata[0].name;
			dailyProgress = detaildata.reduce(function (res, obj) {
				let date = moment.unix(obj.time).format('YYYYMMDD');

				if (!(date in res)) {
					res.__array.push(res[date] = { date: date, time: obj.time, actions: obj.actions, progress: obj.progress });
				}
				else {
					res[date].actions += +obj.actions;
					res[date].progress += +obj.progress;
				}
				return res;
			}, { __array: [] }).__array.sort(function (a, b) { return b.date - a.date });


			h.push('<div class="pname dark-bg text-center">' + playerName + ': ' + moment.unix(qiround).subtract(11, 'd').format(FH.t('DateShort')) + ` - ` + moment.unix(qiround).format(FH.t('Date')) + '</div>');
			h.push('<p class="dark-bg" style="padding:5px;margin:0;">' + FH.t('Boxes.QiProgress.SnapShotLogDisclaimer') + '</p>')
			h.push('<table id="qiPlayerLogTable" class="foe-table qilog"><thead>');
			h.push('<tr class="sorter-header">');
			h.push('<th class="is-number" data-type="qi-playerlog-group">' + FH.t('General.Date') + '</th>');
			h.push('<th class="is-number text-center" data-type="qi-playerlog-group">' + FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Actions')) + '</th>');
			h.push('<th class="is-number text-center" data-type="qi-playerlog-group">' + FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Progress')) + '</th>');
			h.push('</tr>');
			h.push('</thead><tbody class="qi-playerlog-group">');

			dailyProgress.forEach(day => {
				let id = moment.unix(day.time).format(FH.t('DateTime'));
				h.push('<tr id="qidetail_' + id + '" data-qiround="' + qiround + '" data-player="' + player_id + '" data-id="' + id + '">');
				h.push(`<td class="is-number" data-number="${day.time}">${moment.unix(day.time).format(FH.t('Date'))}</td>
				<td class="is-number text-center" data-number="${day.actions}">${FH.HTML.Format(day.actions)}</td>
				<td class="is-number text-center" data-number="${day.progress}">${FH.HTML.Format(day.progress)}</td>
				</tr>`);
			});

			h.push(`</tbody></table>`);
		}
		else if (content === "filter") {
			detaildata = await QiProgress.db.snapshots.where({ qiround: qiround }).and(function (item) {
				return (item.date >= QiProgress.curDateFilter && item.date <= QiProgress.curDateEndFilter)
			}).toArray();

			detaildata.sort(function (a, b) { return b.time - a.time });

			h.push(`<div class="datetimepicker"><button id="qiLogDatepicker" class="btn">${QiProgress.formatRange()}</button></div>
				<table id="QiProgressLogTable" class="foe-table qilog"><thead>
				<tr class="sorter-header">
				<th class="is-number" data-type="qi-log-group">${FH.t('Boxes.GuildFights.Date')}</th>
				<th class="case-sensitive" data-type="qi-log-group">${FH.t('Boxes.GuildFights.Player')}</th>
				<th class="is-number text-center" data-type="qi-log-group">${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Actions'))}</th>
				<th class="is-number text-center" data-type="qi-log-group">${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Progress'))}</th>
				</tr>
			</thead><tbody class="qi-log-group">`);

			detaildata.forEach(e => {
				h.push(`<tr data-id="${e.time}" id="qitime_${e.time}">
					<td class="is-number" data-number="${e.time}">${moment.unix(e.time).format(FH.t('DateTime'))}</td>
					<td class="case-sensitive" data-text="${FH.helper.str.cleanup(e.name)}">${e.name}</td>
					<td class="is-number text-center" data-number="${e.actions}">${FH.HTML.Format(e.actions)}</td>
					<td class="is-number text-center" data-number="${e.progress}">${FH.HTML.Format(e.progress)}</td>
				</tr>`);
			});

			h.push(`</tbody></table>`);
		}
		else if (content === "guild") {
			h.push(QiProgress.BuildGuildLog(d.guild_id));
		}

		$('#QiProgressPlayerDetailsBody').html(h.join('')).promise().done(function () {

			$('#QiProgressPlayerDetailsBody .qilog').tableSorter();

			if ($('#qiLogDatepicker').length !== 0) {
				QiProgress.intiateDatePicker();
			}
			$('#QiProgressPlayerDetailsBody tr.sorter-header').on('click', function () {
				$(this).parents('.foe-table').find('tr.open').removeClass("open");

			});

			$('#QiProgressPlayerDetailsBody > .foe-table tr').on('click', function () {

				if ($(this).next("tr.detailview").length) {
					$(this).next("tr.detailview").remove();
					$(this).removeClass('open');
				}
				else {
					if (!$(this).hasClass("hasdetail")) return;

					let date = $(this).data("id");
					let player = $(this).data("player");
					let awidth = $(this).find('td:first-child').width();
					let bwidth = $(this).find('td:nth-child(2)').width();
					let cwidth = $(this).find('td:nth-child(3)').width();
					let dwidth = $(this).find('td:nth-child(4)').width();
					let ewidth = $(this).find('td:last-child').width();

					$(this).addClass('open');

					QiProgress.BuildDetailViewLog({ date: date, player: player, width: { a: awidth, b: bwidth, c: cwidth, d: dwidth, e: ewidth } });
				}
			});

		});
	},


	formatRange: () => {
		let text = undefined;
		let dateStart = moment(QiProgress.curDateFilter);
		let dateEnd = moment(QiProgress.curDateEndFilter);

		if (dateStart.isSame(dateEnd)) {
			text = `${dateStart.format(FH.t('Date'))}`;
		}
		else if (dateStart.year() !== (dateEnd.year())) {
			text = `${dateStart.format(FH.t('Date'))}` + ' - ' + `${dateEnd.format(FH.t('Date'))}`;
		}
		else {
			text = `${dateStart.format(FH.t('DateShort'))}` + ' - ' + `${dateEnd.format(FH.t('Date'))}`;
		}

		return text;
	},


	/**
	 * @param qiRound
	 * @returns {Promise<void>}
	 */
	SetBoxNavigation: async (qiRound) => {
		let h = [];
		let i = 0;
		let storageSettings = FH.Storage.getItem('QiProgressProgressSettings')
		let ProgressSettings = (storageSettings != null && storageSettings != 'undefined') ? JSON.parse(FH.Storage.getItem('QiProgressProgressSettings')) : '{}';

		if (QiProgress.AllRounds === undefined || QiProgress.AllRounds === null) {
			// get all available entires
			const qiRounds = await QiProgress.db.history.where('qiround').above(0).keys();
			qiRounds.sort(function (a, b) { return b - a });
			QiProgress.AllRounds = qiRounds;

		}

		//set latest round to show if available and no specific round is set
		if (!qiRound && QiProgress.AllRounds && QiProgress.AllRounds.length) {
			qiRound = QiProgress.AllRounds[i];
		}

		if (qiRound && QiProgress.AllRounds && QiProgress.AllRounds.length) {
			let index = QiProgress.AllRounds.indexOf(qiRound);
			let previousweek = QiProgress.AllRounds[index + 1] || null;
			let nextweek = QiProgress.AllRounds[index - 1] || null;

			h.push(`<div id="qi_roundswitch" class="roundswitch dark-bg">
				${FH.t('Boxes.QiProgress.QiRound')} <button class="btn btn-mid btn-set-week" data-week="${previousweek}"${previousweek === null ? ' disabled' : ''}>&lt;</button> 
				<select id="qi-select-qiRound">`);

				QiProgress.AllRounds.forEach(week => {
					h.push(`<option value="${week}"${qiRound === week ? ' selected="selected"' : ''}>` + moment.unix(week).subtract(11, 'd').format(FH.t('Date')) + ` - ` + moment.unix(week).format(FH.t('Date')) + `</option>`);
				});

				h.push(`</select> 
					<button class="btn btn-mid btn-set-week last" data-week="${nextweek}"${nextweek === null ? ' disabled' : ''}>&gt;</button>`);

			if (qiRound === QiProgress.CurrentQISeason) {
				h.push(`<div id="qiLogFilter" style="float:right">
					<button id="qi_filterProgressList" title="${FH.HTML.Tooltip(FH.t('Boxes.GuildFights.ProgressFilterDesc'))}" class="btn btn-mid" disabled>&#8593;</button>
					</div>`);
			}
			h.push(`</div>`);
		}

		h.push(`<div id="qiContentWrapper"></div>`);

		$('#QiProgressMembers').html(h.join('')).promise().done(function () {

			$('.btn-set-week').off().on('click', function () {
				QiProgress.HistoryView = true;
				let week = $(this).data('week');

				if (!QiProgress.AllRounds.includes(week)) { return }

				QiProgress.BuildProgressList(week);
			});

			$('#qi-select-qiRound').off().on('change', function () {
				QiProgress.HistoryView = true;
				let week = parseInt($(this).val());

				if (!QiProgress.AllRounds.includes(week)) return;

				QiProgress.BuildProgressList(week);
			});

			$('button#qi_showLog').off('click').on('click', function () {
				QiProgress.curDetailViewFilter = { content: 'filter', qiRound: QiProgress.CurrentQISeason };
				QiProgress.ShowPlayerDetailsBox(QiProgress.curDetailViewFilter)
			});

			$('button#qi_filterProgressList').on('click', function () {
				QiProgress.ToggleProgressList('qi_filterProgressList');
			});
		});
	},


	ShowSettings: () => {
		let c = [];
		c.push(`<p>${FH.t('Boxes.General.Export')}: <span class="btn-group"><button class="btn" onclick="QiProgress.ExportList('csv')" title="${FH.HTML.Tooltip(FH.t('Boxes.General.ExportCSV'))}">CSV</button>`);
		c.push(`<button class="btn" onclick="QiProgress.ExportList('json')" title="${FH.HTML.Tooltip(FH.t('Boxes.General.ExportJSON'))}">JSON</button></span></p>`);

		$('#QiProgressListSettingsBox').html(c.join(''));
	},


	/**
	 * Exports the list of the open tab
	 */
	ExportList: (format) => {
		let isGuilds = $('#QiProgressGuilds').is(':visible');
		FH.HTML.ExportTable($(isGuilds ? '#QiGuildsTable' : '#QiProgressTable'), format, isGuilds ? 'QI-Guilds' : 'QI-GuildMembers');
	},

    /**
	 * @param d
	 * @returns {Promise<void>}
	 */
	HandleQiProgress: async (d) => {
		// immer zwei vorhalten, für Referenz Daten (LiveUpdate)
		if (FH.Storage.getItem('QiProgress.NewAction') !== null) {
			QiProgress.PrevAction = JSON.parse(FH.Storage.getItem('QiProgress.NewAction'));
			QiProgress.PrevActionTimestamp = parseInt(FH.Storage.getItem('QiProgress.NewActionTimestamp'));
		}
		else if (QiProgress.NewAction !== null) {
			QiProgress.PrevAction = QiProgress.NewAction;
			QiProgress.PrevActionTimestamp = QiProgress.NewActionTimestamp;
		}

		let players = []
		let sumActions = 0
		let sumProgress = 0

		for (let i in d) {
			if (!d.hasOwnProperty(i)) { break; }
			sumActions += d[i].actionPoints || 0;
			sumProgress += d[i].progressContribution || 0;

			players.push({
				qiround: QiProgress.CurrentQISeason,
				rank: i * 1 + 1,
				player_id: d[i].player.player_id,
				name: d[i].player.name,
				avatar: d[i].player.avatar,
				actions: d[i].actionPoints || 0,
				progress: d[i].progressContribution || 0
			});
		}

		await QiProgress.UpdateDB('history', { participation: players, actions: sumActions, progress: sumProgress });

		QiProgress.HistoryView = false;
		QiProgress.NewAction = players;
		FH.Storage.setItem('QiProgress.NewAction', JSON.stringify(QiProgress.NewAction));

		QiProgress.NewActionTimestamp = moment().unix();
		FH.Storage.setItem('QiProgress.NewActionTimestamp', QiProgress.NewActionTimestamp);

		if ($('#QiProgress').length > 0) {
			QiProgress.BuildProgressList(QiProgress.CurrentQISeason);
            console.log(1)
		}
		else {
			QiProgress.ShowProgressList();
		}
	},


	/**
	 * @param content
	 * @param data
	 * @returns {Promise<void>}
	 */
	UpdateDB: async (content, data) => {
		if (content === 'history') {
			await QiProgress.db.history.put({ 
                qiround: QiProgress.CurrentQISeason, 
                actions: data.actions, 
                progress: data.progress,
				participation: data.participation
            });
		}

		if (content === 'player') {
			let actions = 0

			let CurrentSnapshot = await QiProgress.db.snapshots
				.where({
					qiround: QiProgress.CurrentQISeason,
					player_id: data.player_id
				})
				.first();

			if (CurrentSnapshot === undefined) {
				actions = data.actions
				progress = data.progress
			}
			else {
				actions = data.diffActions
				progress = data.diffProgress
			}

			await QiProgress.db.snapshots.add({
				qiround: QiProgress.CurrentQISeason,
				player_id: data.player_id,
				name: data.name,
				date: parseInt(moment.unix(data.time).format("YYYYMMDD")),
				time: data.time,
				actions: actions,
				progress: progress
			});
		}

	},

	/**
	 * Filters the list for players with new progress
	 */
	ToggleProgressList: (id) => {
		let elem = $('#QiProgressTable > tbody');
		let nelem = elem.find('tr.new');
		let act = $('#' + id).hasClass('filtered') ? 'show' : 'hide';

		if (act === 'hide') {
			if (nelem.length !== 0) {
				let oelem = elem.find('tr:not(.new)');
				QiProgress.ProgressSettings.showOnlyActivePlayers = 1;
				$('#QiProgressTable > thead .text-warning').hide();
				oelem.hide();
				$('#' + id).addClass('filtered btn-green');
			}
		}

		else if (act === 'show') {
			elem.find('tr').show();
			QiProgress.ProgressSettings.showOnlyActivePlayers = 0;
			$('#QiProgressTable > thead .text-warning').show();
			$('#' + id).removeClass('filtered btn-green');
		}
	},


   DeleteOldSnapshots: async (qiround) => {
       let deleteCount = await QiProgress.db.snapshots.where("qiround").notEqual(qiround).delete();
   },

	// tabs and guild list

	GuildList: {
		round: null,
		guilds: new Map(), // id => all known points of the guild up to the end of the round, oldest first
	},


	CreateBox: () => {
		if ($('#QiProgressList').length > 0) return;

		FH.HTML.Box({
			id: 'QiProgressList',
			title: FH.t('Boxes.QiProgress.Title'),
			auto_close: true,
			dragdrop: true,
			minimize: true,
			resize: true,
			settings: QiProgress.ShowSettings,
			active_maps: "guild_raids"
		});
		FH.HTML.AddCssFile('qiprogress');

		$('#QiProgressListBody').html(`
			<div class="tabs">
				<ul class="horizontal dark-bg">
					<li data-tab="members"><span>${FH.t('Boxes.QiProgress.TabMembers')}</span></li>
					<li data-tab="guilds"><span>${FH.t('Boxes.QiProgress.TabGuilds')}</span></li>
				</ul>
			</div>
			<div id="QiProgressMembers"></div>
			<div id="QiProgressGuilds"></div>
		`);

		$('#QiProgressListBody')
			.on('click', '[data-tab]', function () {
				let tab = $(this).data('tab');
				QiProgress.OpenTab(tab);

				if (tab === 'members' && $('#QiProgressMembers').is(':empty')) QiProgress.ShowStoredMembers();
				if (tab === 'guilds' && $('#QiProgressGuilds').is(':empty')) QiProgress.BuildGuildList();
			})
			.on('click', '#QiProgressGuilds [data-round]', function () {
				QiProgress.BuildGuildList($(this).data('round'));
			})
			.on('change', '#QiProgressGuilds select', function () {
				QiProgress.BuildGuildList(parseInt($(this).val()));
			})
			.on('click', '[data-action="stats"]', QiProgress.ShowStats)
			.on('click', '[data-action="changed"]', function () {
				$(this).toggleClass('btn-green');
				$('#QiGuildsTable tbody tr:not(.new)').toggle(!$(this).hasClass('btn-green'));
			})
			.on('click', '#QiGuildsTable [data-guild]', function () {
				QiProgress.ShowPlayerDetailsBox({ content: 'guild', guild_id: $(this).data('guild') });
			});
	},


	OpenTab: (tab) => {
		$('#QiProgressListBody [data-tab]').each(function () {
			$(this).toggleClass('active', $(this).data('tab') === tab);
		});
		$('#QiProgressMembers').toggle(tab === 'members');
		$('#QiProgressGuilds').toggle(tab === 'guilds');
	},


	/**
	 * Member list from the stored data, for when the game hasn't sent the member activity yet
	 */
	ShowStoredMembers: async () => {
		if (!QiProgress.NewAction && QiProgress.CurrentQISeason) {
			let stored = await QiProgress.db.history.get(QiProgress.CurrentQISeason);
			QiProgress.NewAction = stored?.participation ?? null;
		}

		if (!QiProgress.NewAction) {
			$('#QiProgressMembers').html(`<p class="text-center">${FH.t('Boxes.QiProgress.NoMembers')}</p>`);
			return;
		}

		// only HandleQiProgress may save, otherwise the same progress would be logged twice
		QiProgress.HistoryView = true;
		QiProgress.BuildProgressList(QiProgress.CurrentQISeason);
	},


	/**
	 * Rounds with at least one snapshot, newest first. The break after a round still belongs to it
	 */
	GetStoredRounds: async () => {
		let keys = await QiProgress.db.guildRanking.toCollection().primaryKeys(),
			stored = new Map();

		for (let [championship, time] of keys) {
			let round = QiProgress.GetRounds(championship).findLast(r => r.start <= time);
			if (round) stored.set(round.start, { ...round, championship });
		}
		return [...stored.values()].sort((a, b) => b.start - a.start);
	},


	BuildGuildList: async (start = null) => {
		let rounds = await QiProgress.GetStoredRounds(),
			index = Math.max(0, rounds.findIndex(r => r.start === start)),
			round = rounds[index];

		if (!round) {
			$('#QiProgressGuilds').html(`<p class="text-center">${FH.t('Boxes.QiProgress.Stats.NoData')}</p>`);
			return;
		}

		let { snapshots, guilds } = await QiProgress.LoadRanking(round.championship, round.next),
			newest = QiProgress.NewestTime(snapshots),
			isCurrent = moment().unix() < round.next,
			changed = 0;

		QiProgress.GuildList = { round, guilds };

		let rows = [...guilds.values()]
			.map(points => ({ points, guild: points[points.length - 1] }))
			.sort((a, b) => a.guild.rank - b.guild.rank || b.guild.time - a.guild.time)
			.map(({ points, guild }) => {
				let previous = points[points.length - 2],
					isNewest = guild.index === snapshots.length - 1,
					gained = isCurrent && isNewest && previous ? guild.points - previous.points : 0,
					rate = QiProgress.GetRate(guild, points),
					stale = QiProgress.StaleText(guild, newest, isCurrent),
					name = FH.HTML.escapeHtml(guild.name);

				if (gained > 0) changed++;

				return `<tr class="clickable ${gained > 0 ? 'new bg-green' : ''} ${guild.id === FH.Guild.ID ? 'mark-row' : ''}" data-guild="${guild.id}">
					<td style="display:none">${guild.id}</td>
					<td class="tdmin" data-number="${guild.rank}">${guild.rank}.</td>
					<td class="tdmin">${guild.flag ? `<img src="${srcLinks.get('/shared/clanflags/' + guild.flag.toLowerCase() + '.jpg', true)}">` : ''}</td>
					<td exportvalue="${name}">${name}${stale ? ` <small class="text-warning" title="${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Stats.StaleDesc'))}">&#9888; ${isCurrent ? stale : FH.t('Boxes.QiProgress.Stats.Older').replace('__time__', stale)}</small>` : ''}</td>
					<td class="text-center" data-number="${guild.points}">${FH.HTML.Format(guild.points)}${gained > 0 ? ` <small class="text-success">&#8593; ${FH.HTML.Format(gained)}</small>` : ''}</td>
					<td class="text-center" data-number="${rate === null ? '' : Math.round(rate)}">${rate === null ? '&ndash;' : FH.HTML.Format(Math.round(rate))}</td>
				</tr>`;
			});

		let switchButton = (target, label) => `<button class="btn btn-mid" ${target ? `data-round="${target.start}"` : 'disabled'}>${label}</button>`,
			options = rounds.map(r => `<option value="${r.start}"${r === round ? ' selected' : ''}>${moment.unix(r.start).format(FH.t('Date'))} - ${moment.unix(r.end).format(FH.t('Date'))}</option>`);

		$('#QiProgressGuilds').html(`
			<div id="qi_guildswitch" class="dark-bg flex between">
				<div>
					${FH.t('Boxes.QiProgress.QiRound')} ${switchButton(rounds[index + 1], '&lt;')}
					<select>${options.join('')}</select>
					${switchButton(rounds[index - 1], '&gt;')}
				</div>
				<div>
					<button class="btn btn-mid" data-action="stats">${FH.t('Boxes.QiProgress.Stats.Open')}</button>
					${isCurrent ? `<button class="btn btn-mid" data-action="changed" title="${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.ChangedGuilds'))}"${changed ? '' : ' disabled'}>&#8593; ${changed || ''}</button>` : ''}
				</div>
			</div>
			<table id="QiGuildsTable" class="foe-table">
				<thead class="sticky">
					<tr>
						<th style="display:none" data-export="Guild_ID"></th>
						<th data-export="Rank"></th>
						<th></th>
						<th data-export="Guild">${FH.t('General.Guild')}</th>
						<th class="text-center" data-export="Points">${FH.t('Boxes.QiProgress.Stats.Points')}</th>
						<th class="text-center" data-export="PointsPerHour">${FH.t('Boxes.QiProgress.Stats.Rate')}</th>
					</tr>
				</thead>
				<tbody>${rows.join('')}</tbody>
			</table>
		`);
	},


	/**
	 * Daily log of a guild in the round shown in the list: the last known points of each day
	 */
	BuildGuildLog: (guildId) => {
		let { round, guilds } = QiProgress.GuildList,
			points = guilds.get(guildId),
			days = [...new Map(points.map(p => [moment.unix(p.time).format('YYYYMMDD'), p])).values()];

		let rows = days.map((day, i) => ({ ...day, gained: i > 0 ? day.points - days[i - 1].points : null }))
			.filter(day => day.time >= round.start)
			.reverse()
			.map(day => `<tr>
				<td class="is-number" data-number="${day.time}">${moment.unix(day.time).format(FH.t('Date'))}</td>
				<td class="is-number text-center" data-number="${day.gained ?? 0}">${day.gained === null ? '&ndash;' : FH.HTML.Format(day.gained)}</td>
				<td class="is-number text-center" data-number="${day.points}">${FH.HTML.Format(day.points)}</td>
			</tr>`);

		return `<div class="pname dark-bg text-center">${FH.HTML.escapeHtml(points[points.length - 1].name)}: ${moment.unix(round.start).format(FH.t('DateShort'))} - ${moment.unix(round.end).format(FH.t('Date'))}</div>
			<p class="dark-bg" style="padding:5px;margin:0;">${FH.t('Boxes.QiProgress.GuildLogDisclaimer')}</p>
			<table class="foe-table qilog">
				<thead>
					<tr class="sorter-header">
						<th class="is-number" data-type="qi-guildlog-group">${FH.t('General.Date')}</th>
						<th class="is-number text-center" data-type="qi-guildlog-group">${FH.t('Boxes.QiProgress.Gained')}</th>
						<th class="is-number text-center" data-type="qi-guildlog-group">${FH.t('Boxes.QiProgress.Stats.Points')}</th>
					</tr>
				</thead>
				<tbody class="qi-guildlog-group">${rows.join('')}</tbody>
			</table>`;
	},

	// ranking chart

	StatsConfig: {
		roundLength: 14 * 86400,
		roundDuration: 11 * 86400,
		rounds: 6,
		defaultGuilds: 5,
		maxGuilds: 10,
		staleAfter: 3600,
		rateWindow: 86400,
		ownColor: '#ffe7ba',
		// the order keeps neighbouring lines apart for color-blind players
		colors: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b', '#0aac23', '#9887ef', '#eb6263', '#b0b0b0'],
	},
	Stats: {
		chart: null,
		view: 'championship',
		snapshots: [],
		offset: 0, // number of snapshots before the shown period
		guilds: new Map(), // id => all known points of the guild, oldest first
		drawn: [],
		colors: {},
		hidden: new Set(),
	},


	/**
	 * End of the running championship. Stored, because the ranking can be opened before the game sends it again
	 */
	SetChampionship: (championship) => {
		if (!championship?.endsAtTimestamp) return;
		FH.Storage.setItem('QiProgress.ChampionshipEnd', championship.endsAtTimestamp);
	},


	GetChampionship: () => {
		return parseInt(FH.Storage.getItem('QiProgress.ChampionshipEnd')) || null;
	},


	/**
	 * Saves a page of the QI ranking. Pages opened within the same hour share a snapshot, unchanged points are saved too:
	 * they show that the guild was checked
	 */
	HandleRanking: async (ranking, openBox = false) => {
		let championship = QiProgress.GetChampionship(),
			now = moment().unix();

		if (ranking?.category?.value !== 'guild_raids' || !ranking.rankings?.length) return;
		if (!championship || now > championship) return;

		let time = moment().startOf('hour').unix(),
			table = QiProgress.db.guildRanking;

		await QiProgress.db.transaction('rw', table, async () => {
			let snapshot = await table.get([championship, time]),
				guilds = new Map((snapshot?.guilds ?? []).map(g => [g.id, g]));

			for (let { clan, rank, points } of ranking.rankings) {
				if (clan) guilds.set(clan.id, { id: clan.id, name: clan.name, flag: clan.flag, rank: rank, points: points || 0, time: now });
			}

			await table.put({ championship, time, guilds: [...guilds.values()] });
		});

		if (openBox && Settings.GetSetting('ShowQIPlayerInfo') != false) {
			QiProgress.CreateBox();
			QiProgress.OpenTab('guilds');
		}
		if ($('#QiProgressList').length > 0) QiProgress.BuildGuildList();
		if ($('#QiStats').length > 0) QiProgress.BuildStats();
	},


	/**
	 * Snapshots of a championship and the points of every guild in them
	 */
	LoadRanking: async (championship, until = Infinity) => {
		let all = await QiProgress.db.guildRanking.where('championship').equals(championship).sortBy('time'),
			snapshots = all.filter(s => s.time < until),
			guilds = new Map();

		snapshots.forEach((snapshot, index) => {
			for (let guild of snapshot.guilds) {
				if (!guilds.has(guild.id)) guilds.set(guild.id, []);
				guilds.get(guild.id).push({ ...guild, index });
			}
		});
		return { snapshots, guilds };
	},


	ShowStats: async () => {
		if ($('#QiStats').length > 0) {
			FH.HTML.CloseOpenBox('QiStats');
			return;
		}

		FH.HTML.Box({
			id: 'QiStats',
			title: FH.t('Boxes.QiProgress.Stats.Title'),
			auto_close: true,
			dragdrop: true,
			minimize: true,
		});
		FH.HTML.AddCssFile('stats');
		FH.HTML.AddCssFile('qiprogress');

		QiProgress.Stats.view = 'championship';
		QiProgress.Stats.hidden.clear();

		$('#QiStatsBody').html(`
			<div class="tabs">
				<ul class="horizontal dark-bg">
					<li class="active" data-view="championship"><span>${FH.t('Boxes.QiProgress.Stats.Championship')}</span></li>
					<li data-view="round"><span>${FH.t('Boxes.QiProgress.Stats.Round')}</span></li>
				</ul>
			</div>
			<div id="QiStatsInfo" class="dark-bg p5 flex between"><span></span><button class="btn btn-slim" data-action="csv">CSV</button></div>
			<div id="QiStatsChart"></div>
			<div id="QiStatsTooltip" class="chartTooltip" style="display:none;"></div>
			<div id="QiStatsFooter" class="dark-bg p5">
				<div id="QiStatsPicker" style="display:none;">
					<input type="text" placeholder="${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Stats.Search'))}">
					<div class="guilds"></div>
				</div>
				<div id="QiStatsLegend" class="chartLegend text-center"></div>
			</div>
		`);

		$('#QiStats').on('click', '#QiStatsclose', () => {
			QiProgress.Stats.chart?.destroy();
			QiProgress.Stats.chart = null;
		});

		$('#QiStatsBody')
			.on('click', '[data-view]', function () {
				$(this).addClass('active').siblings().removeClass('active');
				QiProgress.Stats.view = $(this).data('view');
				QiProgress.BuildStats();
			})
			.on('click', '[data-action="csv"]', QiProgress.ExportStats)
			.on('click', '[data-action="add"]', () => {
				$('#QiStatsPicker').toggle();
				$('#QiStatsPicker input').val('').trigger('input').trigger('focus');
			})
			.on('click', '[data-action="remove"]', function (e) {
				e.stopPropagation();
				QiProgress.SetAddedGuilds(QiProgress.GetAddedGuilds().filter(id => id !== $(this).closest('[data-guild]').data('guild')));
			})
			.on('click', '#QiStatsLegend [data-toggleall]', QiProgress.ToggleAllGuilds)
			.on('click', '#QiStatsLegend [data-guild]', function () {
				QiProgress.ToggleGuild($(this).data('guild'));
			})
			.on('click', '#QiStatsPicker [data-guild]', function () {
				if (QiProgress.Stats.drawn.length >= QiProgress.StatsConfig.maxGuilds) return;
				QiProgress.SetAddedGuilds([...QiProgress.GetAddedGuilds(), $(this).data('guild')]);
			})
			.on('input', '#QiStatsPicker input', QiProgress.BuildPicker)
			.on('click', (e) => {
				if (!$(e.target).closest('#QiStatsPicker, [data-action="add"]').length) $('#QiStatsPicker').hide();
			});

		await FH.helper.loadChartJS();
		await QiProgress.BuildStats();
	},


	/**
	 * Guilds the player added to the chart, they last for one championship
	 */
	GetAddedGuilds: () => {
		let stored = JSON.parse(FH.Storage.getItem('QiProgress.StatsGuilds') || '{}');
		return stored.championship === QiProgress.GetChampionship() ? stored.guilds : [];
	},


	SetAddedGuilds: (guilds) => {
		FH.Storage.setItem('QiProgress.StatsGuilds', JSON.stringify({ championship: QiProgress.GetChampionship(), guilds: guilds }));
		QiProgress.BuildStats();
	},


	ToggleGuild: (id) => {
		let { hidden, chart, drawn } = QiProgress.Stats;

		if (!hidden.delete(id)) hidden.add(id);
		chart.getDatasetMeta(drawn.indexOf(id)).hidden = hidden.has(id);
		chart.update();
		QiProgress.BuildLegend();
	},


	ToggleAllGuilds: () => {
		let { hidden, chart, drawn } = QiProgress.Stats,
			hide = !drawn.every(id => hidden.has(id));

		drawn.forEach((id, i) => {
			hide ? hidden.add(id) : hidden.delete(id);
			chart.getDatasetMeta(i).hidden = hide;
		});
		chart.update();
		QiProgress.BuildLegend();
	},


	/**
	 * The own guild with the 2 guilds before and after it. At the top of the ranking the list is filled from below
	 */
	GetDefaultGuilds: () => {
		let { snapshots } = QiProgress.Stats,
			count = QiProgress.StatsConfig.defaultGuilds,
			snapshot = snapshots.findLast(s => s.guilds.some(g => g.id === FH.Guild.ID)) ?? snapshots[snapshots.length - 1],
			own = snapshot.guilds.find(g => g.id === FH.Guild.ID),
			first = Math.max(1, (own?.rank ?? 1) - Math.floor(count / 2));

		return snapshot.guilds.filter(g => g.rank >= first && g.rank < first + count).map(g => g.id);
	},


	/**
	 * Loads the snapshots of the championship and draws everything in the box again
	 */
	BuildStats: async () => {
		let { Stats, StatsConfig } = QiProgress,
			championship = QiProgress.GetChampionship(),
			{ snapshots, guilds } = championship ? await QiProgress.LoadRanking(championship) : { snapshots: [], guilds: new Map() };

		if ($('#QiStats').length === 0) return;

		Stats.chart?.destroy();
		Stats.chart = null;

		Stats.snapshots = snapshots;
		Stats.guilds = guilds;

		$('#QiStatsInfo button').toggle(snapshots.length > 0);
		$('#QiStatsFooter').toggle(snapshots.length > 0);
		if (snapshots.length === 0) {
			$('#QiStatsInfo span').text('');
			$('#QiStatsChart').html(`<p class="text-center">${FH.t('Boxes.QiProgress.Stats.NoData')}</p>`);
			return;
		}

		let rank = id => QiProgress.LastKnown(id).rank,
			added = QiProgress.GetAddedGuilds().filter(id => Stats.guilds.has(id));
		Stats.drawn = [...new Set([...QiProgress.GetDefaultGuilds(), ...added])].slice(0, StatsConfig.maxGuilds).sort((a, b) => rank(a) - rank(b));

		// a guild keeps its color as long as it is drawn
		Stats.colors = Object.fromEntries(Stats.drawn.filter(id => Stats.colors[id]).map(id => [id, Stats.colors[id]]));
		for (let id of Stats.drawn) {
			Stats.colors[id] ??= id === FH.Guild.ID ? StatsConfig.ownColor : StatsConfig.colors.find(c => !Object.values(Stats.colors).includes(c));
		}

		let newest = QiProgress.NewestTime();
		$('#QiStatsInfo span').text(`${FH.t('Boxes.QiProgress.Stats.LastSnapshot')}: ${FH.DateFormat.format(newest * 1000, 'dateTimeLong')} (${moment.unix(newest).fromNow()})`);

		QiProgress.BuildChart(championship);
		QiProgress.BuildLegend();
		QiProgress.BuildPicker();
	},


	NewestTime: (snapshots = QiProgress.Stats.snapshots) => {
		return Math.max(...snapshots[snapshots.length - 1].guilds.map(g => g.time));
	},


	/**
	 * Newest points of a guild, up to a snapshot
	 */
	LastKnown: (id, index = Infinity) => {
		return QiProgress.Stats.guilds.get(id)?.findLast(p => p.index <= index);
	},


	/**
	 * Age of a guild's points, empty while they are as new as the rest
	 */
	StaleText: (point, reference, suffix = true) => {
		if (reference - point.time <= QiProgress.StatsConfig.staleAfter) return '';
		return suffix ? moment.unix(point.time).fromNow() : moment.duration(reference - point.time, 's').humanize();
	},


	/**
	 * Start of every round, counted back from the end of the championship
	 */
	GetRounds: (championship) => {
		let { rounds, roundLength, roundDuration } = QiProgress.StatsConfig;

		return Array.from({ length: rounds }, (_, i) => {
			let start = championship - (rounds - i) * roundLength;
			return { number: i + 1, start: start, end: start + roundDuration, next: start + roundLength };
		});
	},


	BuildChart: (championship) => {
		let { Stats } = QiProgress,
			rounds = QiProgress.GetRounds(championship),
			current = rounds.findLast(r => r.start <= moment().unix()) ?? rounds[0],
			visible = Stats.snapshots.filter(s => Stats.view !== 'round' || s.time >= current.start),
			span = visible.length ? visible[visible.length - 1].time - visible[0].time : 0;

		Stats.offset = Stats.snapshots.length - visible.length;

		let datasets = Stats.drawn.map(id => {
			let points = new Map(Stats.guilds.get(id).map(p => [p.index, p]));

			return {
				label: QiProgress.LastKnown(id).name,
				guildId: id,
				borderColor: Stats.colors[id],
				backgroundColor: Stats.colors[id],
				borderWidth: id === FH.Guild.ID ? 3 : 2,
				hidden: Stats.hidden.has(id),
				spanGaps: true,
				// dashed where snapshots without this guild lie in between
				segment: { borderDash: ctx => ctx.p0.skip || ctx.p1.skip ? [5, 4] : undefined },
				// every dataset has an entry for each snapshot, the shared tooltip relies on the index
				data: visible.map((snapshot, i) => {
					let point = points.get(i + Stats.offset);
					return { x: (point?.time ?? snapshot.time) * 1000, y: point?.points ?? null };
				}),
			};
		});

		let canvas = document.createElement('canvas');
		canvas.width = 1050;
		canvas.height = 450;
		$('#QiStatsTooltip').hide();
		$('#QiStatsChart').empty().append(canvas);

		Chart.Tooltip.positioners.cursor = function (items, eventPosition) {
			return eventPosition ?? Chart.Tooltip.positioners.average.call(this, items);
		};

		let roundMarks = {
			id: 'qiRounds',
			beforeDatasetsDraw: (chart) => {
				let { ctx, chartArea, scales: { x } } = chart;

				ctx.save();
				ctx.strokeStyle = ctx.fillStyle = '#ffe7ba80';
				ctx.font = '11px sans-serif';
				ctx.setLineDash([2, 3]);
				for (let round of rounds) {
					if (round.end * 1000 < x.min || round.start * 1000 > x.max) continue;

					let left = chartArea.left;
					if (round.start * 1000 >= x.min) {
						left = x.getPixelForValue(round.start * 1000);
						ctx.beginPath();
						ctx.moveTo(left, chartArea.top);
						ctx.lineTo(left, chartArea.bottom);
						ctx.stroke();
					}
					ctx.fillText(FH.t('Boxes.QiProgress.Stats.RoundNumber').replace('__number__', round.number), left + 4, chartArea.top + 10);
				}
				ctx.restore();
			}
		};

		Stats.chart = new Chart(canvas, {
			type: 'line',
			data: { datasets: datasets },
			options: {
				animation: false,
				color: '#ccc',
				interaction: { mode: 'index', intersect: false },
				pointRadius: 2,
				pointHitRadius: 5,
				scales: {
					x: {
						type: 'time',
						time: {
							unit: span > 3 * 86400 ? 'day' : 'hour',
							displayFormats: { hour: 'dd, HH:mm', day: 'dd, DD.MM' }
						},
						ticks: { maxRotation: 45, color: '#ccc' }
					},
					y: { beginAtZero: false, ticks: { color: '#ccc' } }
				},
				plugins: {
					legend: { display: false },
					tooltip: {
						enabled: false,
						position: 'cursor',
						external: ({ chart, tooltip }) => QiProgress.ShowStatsTooltip(chart, tooltip),
					},
					zoom: {
						pan: { enabled: true, mode: 'x' },
						zoom: { wheel: { enabled: true }, pinch: { enabled: true }, mode: 'x' },
					},
				},
			},
			plugins: [roundMarks]
		});
	},


	BuildLegend: () => {
		let { drawn, colors, hidden } = QiProgress.Stats,
			newest = QiProgress.NewestTime(),
			defaults = QiProgress.GetDefaultGuilds(),
			isFull = drawn.length >= QiProgress.StatsConfig.maxGuilds;

		let items = drawn.map(id => {
			let guild = QiProgress.LastKnown(id),
				stale = QiProgress.StaleText(guild, newest);

			return `<div class="stats-legend-item clickable ${hidden.has(id) ? 'stats-legend-hidden' : ''}" data-guild="${id}">
				<span class="stats-legend-swatch" style="background:${colors[id]}"></span>
				<span class="stats-legend-label">${guild.rank}. ${FH.HTML.escapeHtml(guild.name)}</span>
				${stale ? `<span class="text-warning" title="${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Stats.StaleDesc'))}">&#9888; ${stale}</span>` : ''}
				${defaults.includes(id) ? '' : `<span class="remove" data-action="remove" title="${FH.HTML.Tooltip(FH.t('Boxes.QiProgress.Stats.Remove'))}">&times;</span>`}
			</div>`;
		});

		let title = isFull ? FH.t('Boxes.QiProgress.Stats.Full').replace('__count__', drawn.length) : '';
		items.push(`<button class="btn btn-slim" data-action="add" title="${FH.HTML.Tooltip(title)}"${isFull ? ' disabled' : ''}>+ ${FH.t('Boxes.QiProgress.Stats.Add')}</button>`);

		if (isFull) $('#QiStatsPicker').hide();
		$('#QiStatsLegend').html(Stats.renderToggleAllLegendItem(drawn.every(id => hidden.has(id))) + items.join(''));
	},


	BuildPicker: () => {
		let { guilds, drawn } = QiProgress.Stats,
			newest = QiProgress.NewestTime(),
			search = ($('#QiStatsPicker input').val() || '').trim().toLowerCase();

		let rows = [...guilds.keys()]
			.filter(id => !drawn.includes(id))
			.map(id => QiProgress.LastKnown(id))
			.filter(guild => guild.name.toLowerCase().includes(search))
			.sort((a, b) => a.rank - b.rank)
			.map(guild => `<tr class="clickable" data-guild="${guild.id}">
				<td class="text-right">${guild.rank}.</td>
				<td>${FH.HTML.escapeHtml(guild.name)}</td>
				<td class="text-right">${FH.HTML.Format(guild.points)}</td>
				<td class="text-warning">${QiProgress.StaleText(guild, newest)}</td>
			</tr>`);

		$('#QiStatsPicker .guilds').html(rows.length ? `<table class="foe-table">${rows.join('')}</table>` : `<p>${FH.t('Boxes.QiProgress.Stats.NotFound')}</p>`);
	},


	/**
	 * Points per hour up to a known point, measured back to the one closest to rateWindow earlier
	 */
	GetRate: (point, points) => {
		let target = point.time - QiProgress.StatsConfig.rateWindow,
			earlier = points.filter(p => p.index < point.index);

		if (!earlier.length) return null;

		let reference = earlier.reduce((closest, p) => Math.abs(p.time - target) < Math.abs(closest.time - target) ? p : closest),
			hours = (point.time - reference.time) / 3600;

		return hours > 0 ? Math.max(0, point.points - reference.points) / hours : null;
	},


	ShowStatsTooltip: (chart, tooltip) => {
		let el = document.getElementById('QiStatsTooltip');
		if (!el) return;

		if (tooltip.opacity === 0 || !tooltip.dataPoints?.length) {
			el.style.display = 'none';
			return;
		}

		let { drawn, colors, hidden, snapshots, offset } = QiProgress.Stats,
			index = tooltip.dataPoints[0].dataIndex + offset,
			time = Math.max(...snapshots[index].guilds.map(g => g.time)),
			num = value => value === null ? '&ndash;' : Math.round(value).toLocaleString(FH.t('Local'));

		let rows = drawn.filter(id => !hidden.has(id))
			.map(id => QiProgress.LastKnown(id, index))
			.filter(Boolean)
			.sort((a, b) => b.points - a.points)
			.map(guild => {
				let next = snapshots[guild.index].guilds.find(g => g.rank === guild.rank + 1),
					stale = QiProgress.StaleText(guild, time, false);

				return `<tr${stale ? ' class="stale"' : ''}>
					<td><span class="stats-tooltip-swatch" style="background:${colors[guild.id]}"></span> ${guild.rank}. ${FH.HTML.escapeHtml(guild.name)}</td>
					<td class="text-right">${num(guild.points)}</td>
					<td class="text-right">${num(next ? guild.points - next.points : null)}</td>
					<td class="text-right">${num(QiProgress.GetRate(guild, QiProgress.Stats.guilds.get(guild.id)))}</td>
					<td>${stale ? FH.t('Boxes.QiProgress.Stats.Older').replace('__time__', stale) : ''}</td>
				</tr>`;
			});

		el.innerHTML = `<div class="stats-tooltip-title">${FH.DateFormat.format(time * 1000, 'dateTimeLong')}</div>
			<table class="stats-tooltip-table">
				<tr>
					<th>${FH.t('General.Guild')}</th>
					<th class="text-right">${FH.t('Boxes.QiProgress.Stats.Points')}</th>
					<th class="text-right">${FH.t('Boxes.QiProgress.Stats.Ahead')}</th>
					<th class="text-right">${FH.t('Boxes.QiProgress.Stats.Rate')}</th>
					<th></th>
				</tr>
				${rows.join('')}
			</table>`;

		let boxRect = document.getElementById('QiStats').getBoundingClientRect(),
			canvasRect = chart.canvas.getBoundingClientRect();

		el.style.display = 'block';

		let left = canvasRect.left - boxRect.left + tooltip.caretX + 16,
			top = canvasRect.top - boxRect.top + tooltip.caretY + 16;

		if (left + el.offsetWidth > boxRect.width) left -= el.offsetWidth + 32;
		if (top + el.offsetHeight > boxRect.height) top -= el.offsetHeight + 32;

		el.style.left = Math.max(0, left) + 'px';
		el.style.top = Math.max(0, top) + 'px';
	},


	ExportStats: () => {
		let series = QiProgress.Stats.chart.data.datasets.map(ds => ({
			name: ds.label.replace(/"/g, '""'),
			data: ds.data.filter(p => p.y !== null),
		}));

		Stats.exportCSV(series, `qi-guilds-${moment().format('YYYY-MM-DD')}.csv`);
	},
}