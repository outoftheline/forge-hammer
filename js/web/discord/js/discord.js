/*
 * Copyright (C) 2026 FoE-Helper team - All Rights Reserved
 * Copyright (C) 2026 Forge Hammer
 * Licensed under AGPL - see LICENSE.md for details.
*/

let Discord = {

	StorageName: 'DiscordWebHooks',
	WebHooks: [],
	WebHooksUrls: [],
	WebHookDone: {},
	ActiveEntry: 0,


	init: ()=> {
		let webhooks = JSON.parse(FH.Storage.getItem(Discord.StorageName));
		if (webhooks) {
			Discord.WebHooks = webhooks;
		}

		let url = JSON.parse(FH.Storage.getItem('DiscordWebHookUrls'));
		if (url) {
			Discord.WebHooksUrls = url;
		}
	},


	BuildBox: ()=> {
		if ($('#Discord').length === 0) {
			FH.HTML.Box({
				id: 'Discord',
				title: FH.t('Boxes.Discord.Title'),
				auto_close: true,
				dragdrop: true,
				resize: true
			});

			FH.HTML.AddCssFile('discord');
		}
		else {
			FH.HTML.CloseOpenBox('Discord');
			return ;
		}

		Discord.BuildContent();
	},

	BuildContent: ()=> {
		let h = [],
			$body = $('body');
		h.push('<div id="helperWebhook"></div>');

		h.push(`<h1 class="p5 dark-bg">${FH.t('Boxes.Discord.TitleEntries')}</h1>`);
		h.push(`<ul class="foe-table">`);

		for(let i in Discord.WebHooks) {
			if(!Discord.WebHooks.hasOwnProperty(i) || !Discord.WebHooks[i]) {
				continue;
			}

			let d = Discord.WebHooks[i];

			h.push(`<li data-entry="${i}" class="clickable" title="${FH.t('Boxes.Discord.EditEntry')}" onclick="${(d.type != 'template' ? `Discord.EntryForm(${i})` : `Discord.TemplateForm(${i})`)}">
				<span>`);
				if (d.type == 'template')
					h.push(`<b>${d.name}</b> `);

				h.push(`<span class="text-smaller">${d.message}</span>
				</span>
					
				<span style="white-space:nowrap;" class="text-right">
					<span class="btn-group">`);
					if (d.type != 'template')
						h.push(`<button class="btn btn-green btn-slim" role="button" type="button" onclick="event.stopPropagation(); Discord.SendEntry(${i})">${FH.t('General.Send')}</button>`);

					h.push(`<button class="btn btn-slim" role="button" type="button" data-original-title="${FH.t('Boxes.Discord.CopyTitle')}" onclick="event.stopPropagation(); Discord.CopyEntry(${i})"><img src="${FH.extUrl}js/web/discord/images/copy-paste.svg" style="width: 17px;" alt="" /></button>
					<button class="btn btn-slim btn-delete icon" role="button" type="button" onclick="event.stopPropagation(); Discord.Delete(${i})"></button>
					
					</span>
				</span>
			</li>`);
		}

		h.push(`</ul>
			<div class="formWrapper"></div>`);

		h.push(`<div class="flex between p5">
			<button class="btn" id="addDiscordEntry" onclick="Discord.EntryForm()">${FH.t('Boxes.Discord.TitleNewEntry')}</button>
			<button class="btn" id="addDiscordTemplate" onclick="Discord.TemplateForm()">${FH.t('Boxes.Discord.TitleNewTemplate')}</button>
			</div>`);

		$('#DiscordBody').html(h.join(''));

		$('[data-original-title]').tooltip({container: 'body'});

		$body.on('click', '#DiscordWebhookUrlsclose', function (){
			Discord.CloseOverlay('DiscordWebhookUrls');
		});

		Discord.BuildWebhookFormContent();	
	},

	BuildWebhookFormContent(state = '') {
		let h = [];
		state = (Discord.WebHooksUrls.length == 0 ? 'open' : state);

		h.push(`<div class="fham-accordion ${state}">
			<div class="fham-accordion-head p5">
				<strong>${FH.t('Boxes.Discord.WebhookUrlManage')}</strong>
			</div>

			<div class="fham-accordion-body">
				<form onsubmit="return false;" autocomplete="off">
				<table class="foe-table no-hover vertical-middle" style="margin-bottom: 1.5rem;">
				<thead>
				<tbody>`);

		for(let url of Discord.WebHooksUrls) {
			h.push(`<tr>
					<td style="width: 1%;">${url.name}</td>
					<td style="word-break:break-all;font-size:smaller;">${url.url}</td>
					<td style="white-space:nowrap;">
						<button class="btn btn-mid btn-delete" role="button" type="button" onclick="Discord.DeleteWebhookUrl(${Discord.WebHooksUrls.indexOf(url)})">${FH.t('Boxes.Discord.DeleteEntry')}</button>
					</td>`);
			h.push(`</tr>`);
		}

		h.push(`<tr>
			<td style="width: 1%;"><input style="width:80px" id="webhookUrlName" name="name" type="text" placeholder="Name" spellcheck="false"></td>
			<td><input id="webhookUrlInput" name="url" placeholder="Webhook-URL" type="text" spellcheck="false" style="width:100%"></td>
			<td style="white-space:nowrap;" class="text-right"><button class="btn btn-mid" role="button" type="button" onclick="Discord.SaveWebhookUrl()">${FH.t('Boxes.Discord.Save')}</button></td>
		</tr>`);

		h.push(`</tbody></table>
			</form>
			</div>
			</div>`);

		$('#helperWebhook').html(h.join('')).promise().done(function() {
			document.querySelector('#DiscordBody .fham-accordion-head').addEventListener('click',function (event) {
				let $this = $(event.target).parent('.fham-accordion'),
					isOpen = $this.hasClass('open');

				$('#DiscordBody .fham-accordion').removeClass('open');

				if(!isOpen){
					$this.addClass('open');
				}
			});
		});
	},

	IsFormOpen: (id, i)=> {
		let $form = $('#' + id);
		return $form.length > 0 && $form.data('entry') === String(i);
	},

	RemoveForms: ()=> {
		$('#DiscordBody .discord-form-row').remove();
		$('#DiscordBody .formWrapper').html('');
	},

	PlaceForm: (html, id, i = '')=> {
		Discord.RemoveForms();

		let $row = (i !== '' ? $(`#DiscordBody ul.foe-table > li[data-entry="${i}"]`) : $());

		if ($row.length)
			$row.after(`<li class="discord-form-row">${html}</li>`);
		else
			$('#DiscordBody .formWrapper').append(html);

		$('#' + id).data('entry', String(i)).slideDown();
	},

	CloseForm: (id)=> {
		$('#' + id).slideUp(function(){
			let $row = $(this).closest('.discord-form-row');
			($row.length ? $row : $(this)).remove();
		});
		$('#addDiscordEntry').show();
		$('#addDiscordTemplate').show();
	},

	EntryForm: (i = '')=> {
		if (Discord.IsFormOpen('discord-entry-form', i)) {
			Discord.CancelEntryForm();
			return;
		}
		$('#addDiscordEntry').hide();
		$('#addDiscordTemplate').hide();

		let data;

		if(i !== ''){
			data = Discord.WebHooks[parseInt(i)];
		}

		let h = [];

		h.push(`<div id="discord-entry-form" style="display:none;" class="dark-bg discordForm">
			<h1 class="p5">${FH.t('Boxes.Discord.TitleNewEntry')}</h1>
			<form action="" onsubmit="return false;" autocomplete="off">
			<b>${FH.t('Boxes.Discord.WebhookUrl')}</b>
			<ul id="url-list" class="clickable selectablelist">`);
		
		if (Discord.WebHooksUrls.length === 0) {
			h.push(`<li><em>${FH.t('Boxes.Discord.WebhookUrlNeeded')}</em></li>`);
		}
		for(let j in Discord.WebHooksUrls){
			if(!Discord.WebHooksUrls.hasOwnProperty(j)) continue;

			let url = Discord.WebHooksUrls[j];
			let isSelected = url && (
				(data && url['url'] === data['url']) ||
				(!data && Discord.WebHooksUrls.length === 1)
			);

			h.push(`<li data-url="${url['url']}" class="discord-url-item${isSelected ? ' selected' : ''}" onclick="Discord.SelectUrl(this)">${url['name']}</li>`);
		}
		h.push(`</ul>
			<input type="hidden" id="url" value="${data && data['url'] ? data['url'] : (Discord.WebHooksUrls.length === 1 ? Discord.WebHooksUrls[0]['url'] : '')}">
			<b>${FH.t('Boxes.Discord.Message')}</b>
			<textarea id="message" name="message" spellcheck="false">${data ? data['message'] : ':robot: **Test message**\nForge Hammer was here!'}</textarea>
				<div>
				<button class="btn" role="button" type="button" onclick="Discord.CancelEntryForm()">${FH.t('General.Cancel')}</button>&nbsp;
				<button class="btn btn-green" role="button" type="button" onclick="Discord.SendEntry()">${FH.t('General.Send')}</button>&nbsp;
				<button class="btn" role="button" type="button" onclick="Discord.SaveEntry(${i})">${FH.t('General.Save')}</button>
				</div>
			</form>
		</div>`);

		Discord.PlaceForm(h.join(''), 'discord-entry-form', i);
	},

	TemplateForm: (i = '')=> {
		if (Discord.IsFormOpen('discord-template-form', i)) {
			Discord.CancelTemplateForm();
			return;
		}
		$('#addDiscordTemplate').hide();
		$('#addDiscordEntry').hide();

		let data;

		if(i !== ''){
			data = Discord.WebHooks[parseInt(i)];
		}

		let h = [];
		let currentCategory = data?.category || '';
		let multiFieldStyle = currentCategory === 'gbgmulti' ? '' : ' style="display:none;"';

		h.push(`<div id="discord-template-form" style="display:none;" class="dark-bg discordForm">
			<h1 class="p5">${FH.t('Boxes.Discord.TitleNewTemplate')}</h1>
			<form action="" onsubmit="return false;" autocomplete="off">
				<b>${FH.t('Boxes.Discord.Name')}</b>
				<input id="discord-template-name" type="text" value="${data ? data['name'] : ''}" />

				<b>${FH.t('Boxes.Discord.Category')}</b>
				<ul id="category-list" class="clickable selectablelist">
				<li data-category="gbg" class="discord-cat-item${currentCategory === 'gbg' ? ' selected' : ''}" onclick="Discord.SelectCategory(this)">${FH.t('Boxes.General.Guild_Battlegrounds.short')}</li>
				<li data-category="gbgmulti" class="discord-cat-item${currentCategory === 'gbgmulti' ? ' selected' : ''}" onclick="Discord.SelectCategory(this)">${FH.t('Boxes.Discord.CategoryGBGMulti')}</li>
				<li data-category="qi" class="discord-cat-item${currentCategory === 'qi' ? ' selected' : ''}" onclick="Discord.SelectCategory(this)">${FH.t('Boxes.General.Quantum_Incursion.short')}</li>
				<li data-category="gex" class="discord-cat-item${currentCategory === 'gex' ? ' selected' : ''}" onclick="Discord.SelectCategory(this)">${FH.t('Boxes.General.Guild_Expedition.short')}</li>
				</ul>
				<input type="hidden" id="discordcategory" value="${currentCategory}">

				<b class="discord-multi-field"${multiFieldStyle}>${FH.t('Boxes.Discord.Header')}</b>
				<textarea id="discord-template-header" class="discord-multi-field" spellcheck="false"${multiFieldStyle}>${data?.header || ''}</textarea>

				<b>${FH.t('Boxes.Discord.Message')}</b>
				<textarea id="message" name="message" spellcheck="false">${data ? data['message'] : ':robot: #battletype **#name** <t:#time:R>'}</textarea>

				<b class="discord-multi-field"${multiFieldStyle}>${FH.t('Boxes.Discord.Footer')}</b>
				<textarea id="discord-template-footer" class="discord-multi-field" spellcheck="false"${multiFieldStyle}>${data?.footer || ''}</textarea>

				<div class="w-full">
					${FH.t('Boxes.Discord.GBGVariables')}: #name, #battletype, #time, #guild, #vp, #attrition, #neighbors, #progress <br/>
					<a class="external-link" href="https://support.discord.com/hc/en-us/articles/210298617-Markdown-Text-101-Chat-Formatting-Bold-Italic-Underline" target="_blank">${FH.t('Boxes.Discord.MarkdownLinkText')}</a>
				</div>
				<div>
					<button class="btn" onclick="Discord.CancelTemplateForm()">${FH.t('General.Cancel')}</button>
					<button class="btn" onclick="Discord.SaveTemplate(${i})">${FH.t('General.Save')}</button>
				</div>
			</form></div>`);

		Discord.PlaceForm(h.join(''), 'discord-template-form', i);
	},


	SaveEntry: (i = '')=> {
		$('#addDiscordEntry').show();
		const data = {
			url: $('#url').val(),
			message: $('#message').val()
		};

		if(i !== ''){
			Discord.WebHooks[parseInt(i)] = data;
		}
		else {
			Discord.WebHooks.push(data);
		}

		Discord.SaveTheData();
	},


	SaveTemplate: (i = '')=> {
		$('#addDiscordTemplate').show();
		const data = {
			message: $('#message').val(),
			type: 'template',
			category: $('#discordcategory').val(),
			name: $('#discord-template-name').val()
		};

		if (data.category === 'gbgmulti') {
			data.header = $('#discord-template-header').val();
			data.footer = $('#discord-template-footer').val();
		}

		if(i !== ''){
			Discord.WebHooks[parseInt(i)] = data;
		}
		else {
			Discord.WebHooks.push(data);
		}

		// save & rebuild
		Discord.SaveTheData();
	},


	CancelEntryForm: ()=> {
		Discord.CloseForm('discord-entry-form');
	},

	CancelTemplateForm: ()=> {
		Discord.CloseForm('discord-template-form');
	},


	SaveWebhookUrl: ()=> {
		Discord.WebHooksUrls.push({
			name: $('#webhookUrlName').val(),
			url: $('#webhookUrlInput').val(),
		});
		FH.Storage.setItem('DiscordWebHookUrls', JSON.stringify(Discord.WebHooksUrls));
		Discord.BuildWebhookFormContent('open');
	},


	TestEntry: ()=> {
		const url = $('#url').val();

		if(!url) {
			FH.HTML.ShowToastMsg({
				show: 'force',
				head: FH.t('General.Error'),
				text: 'Please select a Webhook URL!',
				type: 'error',
				hideAfter: 6000,
			});

			return;
		}

		let e = {
				url: url,
				message: '**This is only a test!**' + "\n\n" + $('#message').val()
			};

		Discord.PrepareMessageForSend(e);

		FH.HTML.ShowToastMsg({
			show: 'force',
			head: FH.t('General.Success'),
			text: 'The message was sent.',
			type: 'success',
			hideAfter: 2500,
		});
	},


	SendEntry: (entryId = null)=> {
		let url = $('#url').val();
		let msg = $('#message').val();
		if (entryId !== null) {
			url = Discord.WebHooks[entryId].url;
			msg = Discord.WebHooks[entryId].message;
		}
		if(!url) {
			FH.HTML.ShowToastMsg({
				show: 'force',
				head: 'Error',
				text: 'Please select a Webhook URL first!',
				type: 'error',
				hideAfter: 6000,
			});

			return;
		}

		let e = {
				url: url,
				message: msg,
				user: FH.Player.Name
			};

		Discord.PrepareMessageForSend(e);

		FH.HTML.ShowToastMsg({
			show: 'force',
			head: 'Sent!',
			text: 'The message was sent to the webhook.',
			type: 'success',
			hideAfter: 2500,
		});
	},


	/**
	 * Delete a entry from the given index
	 */
	Delete: (i)=> {
		delete Discord.WebHooks[i];

		Discord.WebHooks = Discord.WebHooks.filter(function (el) {
			return el != null;
		});

		Discord.SaveTheData();
	},


	DeleteWebhookUrl: (i)=> {

		// delete entry
		delete Discord.WebHooksUrls[i];

		Discord.WebHooksUrls = Discord.WebHooksUrls.filter(function (el) {
			return el != null;
		});

		// save the array to localstorage
		FH.Storage.setItem('DiscordWebHookUrls', JSON.stringify(Discord.WebHooksUrls));

		Discord.BuildWebhookFormContent('open');
	},


	CopyEntry: (i) => {
		i = parseInt(i);
		let data = Object.assign({}, Discord.WebHooks[i]);

		Discord.WebHooks.push(data);

		Discord.SaveTheData();
	},


	SaveTheData: (rebuild = true)=> {
		// save the array to localstorage
		FH.Storage.setItem(Discord.StorageName, JSON.stringify(Discord.WebHooks));

		if(rebuild){
			// rebuild table
			Discord.BuildContent();
		}
	},


	PrepareMessageForSend: (e)=> {
		Discord.SendMessage(
			e.url, {
				username: (e.user + ' // Forge Hammer') || 'Forge Hammer',
				content: e.message
			}
		)
		.then();
	},


	SendMessage: async (url, msg) => {
		return await fetch(url, {
			method: 'post',
			headers: {
				'Content-Type': 'application/json',
			},
			body: JSON.stringify(msg)
		});
	},


	SelectUrl: (el)=> {
		$('#url-list .discord-url-item').css('font-weight', '').removeClass('selected');
		$(el).css('font-weight', 'bold').addClass('selected');
		$('#url').val($(el).data('url'));
	},


	SelectCategory: (el)=> {
		let wasSelected = $(el).hasClass('selected');
		$('#category-list .discord-cat-item').removeClass('selected');

		if (wasSelected) {
			$('#discordcategory').val('');
			$('#discord-template-form .discord-multi-field').hide();
			return;
		}

		$(el).addClass('selected');
		$('#discordcategory').val($(el).data('category'));
		$('#discord-template-form .discord-multi-field').toggle($(el).data('category') === 'gbgmulti');
	},


	CloseOverlay: (id)=> {
		$(`#${id}`).fadeToggle(function() {
			$(this).remove();
			$('.forgehammer-overlay').remove();
		});
	},

	createGBGMessage: (sector) => {
		let timeAt = moment.unix(sector.lockedUntil - 2)/1000;
		let battleColor = (GuildFights.showTileColors != 0 ? (sector.isAttackBattleType ? '🔴' : '🔵') : '');
		let msg = battleColor +" **" + sector.title + "** <t:" + timeAt + ":t>, <t:" + timeAt + ":R>";
		
		return msg;
	},

	createGBGCustomMessage: (sector,tpl) => {
		let timeAt = moment.unix(sector.lockedUntil - 2)/1000;
		let battleColor = sector.isAttackBattleType ? '🔴' : '🔵';
		
		let neighbors = [];
		for (let n of sector.neighbor) {
			let result = GuildFights.MapData.battlegroundParticipants.find(x => n == x.participantId);
			if (result)
				if (neighbors.find(x => x == result.clan.name) == undefined 
					&& GuildFights.MapData.currentParticipantId !== result.participantId
					&& result.participantId !== sector.ownerId)
						neighbors.push(result.clan.name);
		}
		let progress = [];
		for (let p of sector.conquestProgress) {
			let result = GuildFights.MapData.battlegroundParticipants.find(x => p.participantId == x.participantId);
			if (result)
				progress.push(result.clan.name+`: `+p.progress+`/`+p.maxProgress+` `);
		}

		const vars = {
			'#battletype': battleColor,
			'#name': sector.title,
			'#time': timeAt,
			'#attrition': sector.gainAttritionChance,
			'#guild': sector.owner,
			'#vp': ''+sector.victoryPoints+ (sector.victoryPointsBonus ? " (+" + sector.victoryPointsBonus + ")":''),
			'#neighbors': neighbors.join(", "),
			'#progress': progress.join(", ")
		};

		let msg = (tpl != '') ? Discord.WebHooks.find(x => x.name == tpl).message
        			: '#battletype **#name** @ <t:#name:R> - #attrition%*\n-# :medal:`#vp)`';

		msg = Object.entries(vars).reduce(
			(str, [placeholder, value]) => str.replaceAll(placeholder, value ?? ''),
			msg
		);
		
		return msg;
	},

	sendGBGSector: (id) => {
		let sector = GuildFights.MapData.map.provinces.find(x => x.id === id);
		let msg = Discord.createGBGMessage(sector);

		Discord.PrepareMessageForSend({
			url: GuildFights.discordWebhook.url,
			message: msg,
			user: FH.Player.Name
		});
	},

	sendGBGSectors: () => {
		let msg = ""
		for (let sector of GuildFights.discordCache) {
			msg += Discord.createGBGMessage(sector) + "\n";
		}

		Discord.PrepareMessageForSend({
			url: GuildFights.discordWebhook.url,
			message: msg,
			user: FH.Player.Name
		});
	},

	sendGBGSectorCustom: (id, template)=> {
		let sector = GuildFights.MapData.map.provinces.find(x => x.id === id);
		let msg = Discord.createGBGCustomMessage(sector,template);

		Discord.PrepareMessageForSend({
			url: GuildFights.discordWebhook.url,
			message: msg,
			user: FH.Player.Name
		});
	},

	sendGBGSectorsCustom: (template) => {
		let tpl = Discord.WebHooks.find(x => x && x.name == template);
		let lines = [];

		if (tpl?.header)
			lines.push(tpl.header);

		for (let sector of GuildFights.discordCache) {
			lines.push(Discord.createGBGCustomMessage(sector,template));
		}

		if (tpl?.footer)
			lines.push(tpl.footer);

		let msg = lines.join("\n");

		Discord.PrepareMessageForSend({
			url: GuildFights.discordWebhook.url,
			message: msg,
			user: FH.Player.Name
		});
	}
};

// get all WebHooks
setTimeout(()=>{
	Discord.init();
}, 1000);