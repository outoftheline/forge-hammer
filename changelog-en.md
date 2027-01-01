# Changelog

## Version 1.16.0
### New
- **Reconstruction Mode**: Pseudo-flat mode! The Map can now act as an overlay and move and zoom as you do
- **Menu**: All modules that aren't part of the main menu are now listed in a new menu entry. You can fully customize it: rename categories, reorder menu entries. Change what is visible in the main menu via the star icon
- **Shop Assistant**: Create shopping lists to better plan your expenses - thx Arklur!

### Updated
- **Building Efficiency**: Goods- and FP boosts will be calculated withing the columns of their resources and show what they produce in your current city. Change it back to the flat value in the efficiency settings, if you prefer the old way
- **GB Level costs**: Added a "copy missing goods" button to the unlock costs, so you can easily ask other people for goods
- **Performance**: Took care of a couple more lag issues, there fore the Info Box now has pagination - thx Arklur!
- **GBG Building Costs**: Added neighboring provinces countdowns above the list
- **Market**: New filter for missing goods per era
- **Profile**: Added average FSP production for other players

### Bugfixes
- **Building Efficiency**: Saint Marks Basilicas goods boost was not included

---

## Version 1.15.0
### New
- **Allies**: New tab, that shows skills of every ally at each rarity. You can filter by skill, name and rarity - thanks to Arklur!
- **Production**: The tabs for production boosts have a new "Passive" column, which shows how much a building produces through its boost based on your current city production

### Updated
- **Allies**: New filters added, UI facelift
- **Production**: Current and total amounts now have their own columns, so you can sort by both
- **Building Efficiency**: Boost multipliers are now converted to the boost they have in your city
- **Building Efficiency**: Previous, current and next era goods are now based on the era of the building instead of your own
- **Guild Overview**: You can now choose between the last season and the average of all finished seasons for GE, GBG and QI in the settings
- **GB Calculator**: The running total of your own FP is now hidden by default, you can turn it back on in the settings
- **Performance**: Changed some stuff that could lead to lags, e.g. the game color filters can slow down the game, so they have been reset. If you want to keep using them, please set them again

### Bugfixes
- **GB level costs**: Added a missing highlight for the Statue of Zeus (level 221)
- **City Overview**: Buildings that were placed on new expansions were not visible (real fix)
- **Boosts**: Boost multipliers for QI were calculated wrong

---

## Version 1.14.0
### New
- **Stats**: More data tracked: own boosts and guild member ranking points + battles
- **Settings**: Added "Data management" where you can customize how long entries should be stored
- **Settings**: Added "Latest Updates", so you can read about changes directly in the extension
- **Shop Log**: Track all item store purchases
- The **Spanish translations** have received a massive update thanks to Zelda-Sky!

### Updated
- **GB Calculator**: The new functionality to lock spots that haven't fully been paid is now actually visible
- **GB level costs**: Added some row highlighting to a few GBs to easily see important stat increases
- **Profile**: Added daily average FSP production
- **City Overview**: Removed the eye-icons next to some list items in favor of a button under the list. The window got a rework aswell
- **Stats**: Auto-Aid and GBG Coins are now summed up by type

### Bugfixes
- **City Overview**: Buildings that were placed on new expansions were not visible
- **GB Calculator**: The copper blueprint rewards were missing on Beta

---

## Version 1.13.0
### New
- Color for the windows: Happy Holidays!
- Discord Webhooks for QI: You can post the currently open nodes or the status of the important ones with two clicks!

### Updated
- Discord Webhooks / GBG: The workflow changed a bit. You can now set up templates for multiple sectors and one sector differently. The progress made by other guilds has been added to the placeholders aswell. Selecting the GBG template you want to use if you set up multiple, is now available in the list itself, no switching templates in the settings necessary anymore.
- GB Level costs: You can now see the unlock costs up to whatever level you want to see with one click. They will be compared to your inventory, too.
- GB Calculator: Clicking the number of a place that looks open because the contributor used a lower boost now marks it as taken. The actually paid percentage is calculated and shown for that place, click again to undo.

### Bugfixes
- GB Calculator: Level 100 to 101 was missing for places 6 7
- Previous levels of golden GBs did not use the correct tier contribution boost

---

## Version 1.12.0
### New
- Building Efficiency: Compare stats from other eras for any building that can be downgraded
- Planner: You can now add expansions!
- Data migration: Forge Hammer now copies all data from the FoE Helper databases (if it can) and will work with its own databases from that point onwards. If you want to delete old duplicated Helper data, do so in the settings at Data Import/Export

### Updated
- Ally list: Fragment filter and UI update thanks to enricomg. While he was at it, I updated the sums at the bottom, so they are now categorized
- Building Efficiency: Added filters for road requirements, ally rooms and FSP disabled - also: say goodbye to combined attack ratings
- GB level costs: Added a tooltip to the own part net column to show the Forge Point costs up until that level
- Winter Event: You can now set favorites in the Board Rewards list thanks to W0LFI
- GB Calculator: Your own contribution bonus is now always written in bold text
- GB List now has settings to auto-close it when closing the calculator and you can set the threshold of changed lines
- Guild Member Overview: Added guild goods to the member list
- You can now set notifications in the Ascended Buildings list (found in the City Overview)

### Bugfixes
- GB Investments could be empty

---

## Version 1.11.1
### Update
- Guild Expedition: A warning icon appears in the last 24 hours if you haven't finished it yet
- Market: Your filters are now saved
- Level costs start from the current level of the GB again

### Bugfixes
- Planner: Fixed boost mapping
- GB Calculator: Reworked the reward calculation
- GB List: Could open when other players sent you a message

---

## Version 1.11.0
### New
- GB Calculator: You can add a player as favorite so that you always use your own contribution boost per default
- Shop Assistant: New button to add all buildings of the shop (including upgrade and selection kits) to the Building Efficiency Rating

### Update
- GB Data: Investments and Infobox should now show the correct amounts of FP again, also power leveling is back, but renamed to "level costs" and the unlock costs are added, thx Banana!
- Profile: Other player data is now calculated differently and not dependend on your own efficiency settings anymore
- GB Investments: Added icons for friends and guild mates
- Market: Slightly changed the user interface

### Bugfixes
- Boosts: One of the new boosts was missing

---

## Version 1.10.5
### Update
- Productions: Observatory gold boost is now calculated
- Stats: Added any GB extras from auto(!) aiding. Coins aren't included to prevent cluttered data.

### Bugfixes
- Stats: Himeji and Space Carrier stats are back
- Boosts: Ally boosts weren't calculated anymore
- GB Calculator: Gold Tier settings could be empty
- Planner: GB Update adjustments

---

## Version 1.10.4
### Bugfix
- GB Calculator boost buttons could get stuck or try to work with the wrong tier

---

## Version 1.10.3
### Update
- Profile: Added contribution boosts

### Bugfix
- GB Calculator started the gold boost one level too early
- GB Calculator didnt switch to the correct contribution boost when switching tiers
- Productions: Fixed some boosts, tbc

---

## Version 1.10.1
### Bugfix
- GB Calculator could show copper instead of gold boost

---

## Version 1.10.0
### New
- Halloween color theme
- Planner: You can set your buildings to other eras now
- City Overview: Efficiency highlighting

### Update
- BG Helper: Added next age goods
- Productions: Added medal boosts
- GB Calculator: Both views can now remember the bonus per conversation, activate it in the settings
 
---

## Version 1.9.1
### Update
- Efficiency: Added next age units
- Boosts multipliers will be calculated in your profile now
- Prepared the GB Calculator for the update: powerleveling will be disabled after the update until we have enough data, applied Arc gold boost and added places 6 and 7 in gold levels
- GB List: can now be opened on demand at the GB Calculator
- Power leveling: RAH levels added (thx Filanush)

### Bug Fixes
- City Overview: tooltips at the sidebar are back
- GBG Overview didnt open after the season ended
 
---

## Version 1.8.2
### Update
- GB Calculatior: Only shows the amount of the highest tier blueprints on beta now; also added more Siphon levels
- GBG Currency Overflow: Will display in the last 24 hours of the season when you need to spend currency before it ends

### Bug Fixes
- Allies: A game update made the boosts disappear from the list and all calculations
- City Planner: The latest era was still missing, so calculations were off
 
---
 
## Version 1.8.0
### New
- New color for the windows: Galactic Horizon
- Notifications for (cultural) settlements and QI: create a notification for collectable productions or finished buildings with one click

### Update
- GBG: Adjusted all timers so there is less delay
- City Overview, BG Helper and Info Box can now be opened in a seperate window
- City Overview: Grid view is now also available for your stellar city

### Bug Fixes
- A Game Update added too many buildings and kits to the efficiency window
- GBG VP Stats could break if a guild was renamed
- GBG: Fixed memory leaks
- Production Overview: Buildings connected by a two-lane-road weren't listed anymore

---
 
## Version 1.7.0
### New
- New window color added: Oceanic
- Menu: The GBG entry now shows a countdown for the next province

### Update
- Productions: Added lists for goods boosts, special goods boosts and guild goods boosts, removed disconnected buildings; also: the list now updates when buildings change (motivation, FSP etc.)
- Research: Added a checkbox to hide resources that aren't needed
- GBG List: Owned provinces can now be sorted
 
### Bug Fixes
- City Overview: You could move the city out of sight
- Fixed Upgrade logic: Fridays beta update broke a lot of modules - fixed
- Efficiency: Default Inventory Minimum Score was way too high
- Research: The checkboxes didn't work anymore, because the game data changed
- The City Planner could sometimes have too little data and not display anything - should work better now

---
 
## Version 1.6.0
### New
- Efficiency: Added advanced filters
- City Planner: Added stats comparision

### Update
- You don't have to collect profile data yourself anymore
- Guild Member Overview: The overview will now show the results of the last finished season for GE, GBG and QI
- Production Overview: Tabs will be fixed to the top when scrolling
- Notifications: "Persist" is now preselected when creating a new one
- GBG: Increased the maximum amount of targets to 7 (was 5)
- GE Overview: You can now set the member progress to auto-open
- Menu: You can now change the size of the buttons
- Tooltips: Upgrade list was slightly changed
- City Overview: Added highlighting for buildings that cannot be instantly finished aswell as an estimate of kits you might need when you move to the next era
- Translations: Italian added thx to enricomg and some Dutch added thx to Jurm!

### Bug Fixes
- The Scouting window could be too long
- Fixed the export for the efficiency: Only what is visible will be exported from now on
- Fixed an issue with the event helper for fall
 
---

## Version 1.5.0
### New
- New window color added: Titan
- Settings: Date & Time can now be set up for most windows in the general settings (Thank you, Arklur!)
- Settings: Customizable sounds per module now available

### Update
- Added data for the next era
- Pop out functionality was overhauled and added to two more windows: Daily Productions and Allies
- Building Efficiency: Reworked the UI and added a filter for ascended buildings. The size filter was replaced: just search for building dimensions in the general filter
- City Overview: Search now shows the amount of buildings found and can filter by entity id
- City Overview: Added expansions for other players cities
- City Planner: Added building info when only one is selected
- GBG Guild Stats: A forecast can now be made based on the latest data you collected (thanks again, Arklur!)
- BG Helper: Simplified the UI and reversed the goods rating logic
- Stats: Added the eye icon in the legend, which let's you toggle all values
- Reconstruction Mode Building List: Added filter

### Bug Fixes
- GB Calculator sometimes didn't update after leveling (really fixed now!)
- GB List: list would sometimes update and most of the time not auto-open
- City Overview: the ascended/limited list for other players wasn't actually based on their buildings
- Tooltips: Guild goods were calculated wrong
- GBG Player details: Attrtion will be collected correctly from now on

---
 
## Version 1.4.2
### New
- New Color added: Quantum
- A slightly different menu option was added, thanks to W0LFI

### Update
- Settings: Menu length and position now update without reloading the game
- Menu: The right and bottom menu now also slide when you scroll
- Added attrition to the GBG player view
- Changed the setting that disabled most of the GB calculator to just disable the custom inputs instead
- City Overview: The building lists now highlight the building on mouse over instead of clickling on the eye icon
- GBG Building Reccomendation: Options that will give 80%+ are now highlighted

### Bug Fixes
- GBG window could be empty
- GB Calculator sometimes didn't update after leveling

---
 
## Version 1.4.0
### New
- New contributions to your own GBs since your last login are now tracked via a new tab in the investment tracker. Click on the GB icon in the top bar when in your city. You can remove the icon in the windows settings. Thank you, Arklur
- Building Efficiency: You can now add or substract a number from the calculated score to modify it. Again, thanks to Arklur!
- GB Contribution List: A window will show up with all GBs you want to contribute to based on your message sent in a thread once you open a GB and the calculator. Cross out GBs you contributed to with a click and disable it in the general settings under Pop Ups

### Update
- City Planner: Improvements for building selection and map movement, added a selection filter to the map
- City Map: You can now also grab a list of all ascendable buildings
- GB Calculator: Got a facelift to make both views more similar. When the window is minimized, you will now see the GB and player name
- GBG Overview: Added Guild results to previous seasons when there is data
- GBG List: Added attrition when hovering the time and a highlight in the last 10 minutes before a province unlocks if the attrition is below 20%. Please note that at all times only *current* attrtion is shown, it can change any time.
- GBG Map: Now interacts with the list. Also, when hovering a province adjacent provinces that unlock earlier, will be highlighted
- Reconstruction Mode: Building list and map are now always available via buttons in the top left corner
- Added building tooltips to the production overview

### Bug Fixes
- Final improvements to the building database
- Added ally unit production
- FP in your inventory weren't updated anymore due to a game update
- Settings (local storage) can now be transferred to other worlds (on the same server) again
- Multiple bug fixes for the recurring quest tracker
- The Blue Galaxy Helper slowed down ingame collection
- GB Calculator: Max level was set to zero when switching views

---
 
## Version 1.3.4
### Update
- GBG Targets: Added color for attack type

### Bug Fixes
- Further fixes for the building database

---
 
## Version 1.3.3
### Updated
- City Planner: Added mouse wheel zoom and a smaller font size for buildings
- GBG Targets: You can set up notifications via the target, just hover the image to see it
- Sets & Chains: Should always update automatically now
- Efficiency: You can filter by building entity id now by using an underscore in front: e.g. _expedition or _gr2 for QI buildings

### Bug Fixes
- The Building database never completed on older devices or with bad internet connection which made the extension unusable 
- QI: Progress filter was on by default
- Stats: CSV Download didn't quite match the previous format

---
 
## Version 1.3.1
### Updated
- Reconstruction Mode: You can now load saved plans from the city planner into the minimap. If you place buildings of the same size and with the same street requirements / type on the same spot, they will be highlighted in green
- City Overview: Send other players cities to the planner
- City Planner: Move the map with WASD, move or delete multiple buildings at once, remove streets by using the street placement over them, plans can now be renamed
- Translations: PL (Thanks to Kafo) and FR (Thanks @Damrus le Cruel) updated
- Tooltips: When a military or goods building is collected or a production is started, the current stock is given:
    - Includes the currently started production
    - If the unit window was not opened yet, after the unit amount a +? indicates that the amount of units in stock is unknown
    - If an expansion can be bought with goods, it's cost is indicated in the tooltip and a progress bar indicates the already produced amount of these costs
- Changed the default position of the GBG targets to the top bar

### Bug Fixes
- GB Calculator: A change on Beta broke it for own GBs
- Goods productions were calculated wrong
- City Planner: Goods buildings had the wrong color
- Some windows settings were broken
- Dropdowns in the Statistics and Infobox were adjusted so they better fit the window
- Efficiency: Icons for buildings that can be ascended are back! No idea where they went
- Improved Building of the Building Meta Database
- Tooltips: Building tooltip was missing the special goods at times
- Translations: Translation data was partially not read correctly

---
 
## Version 1.2
### New
- GBG Log: The action log will now be saved when you open it. Please be aware that the game only saves the last 200 entries, so you need to collect data regularly for it to be somewhat accurate. You can access it from the GBG Overview
- GBG Targets: A bunch of the next targeted sectors will be shown on the map. Disable them or change their position in the GBG window.
- City planner: A first version is ready! Use the City Overview to send data over. Any descriptions are currently only available in English.

### Updated
- Stats: CSV export added to all line graphs: player resources, guild resources, units, GBG guild victory points, GBG player progression
- Stats: GBG player progression was moved to the GBG window and only current season will be shown from now on
- GBG Stats: Guild victory point difference can now be compared more easily
- GBG: Added option to open the window automatically when you visit the map
- Shop Assistant: Added search
- Notes: Added setting to open them automatically on game start
- Building Tooltips: now displays when a buildings production can not be accelerated by FSP and whether it upgrades automatically to current era (Thanks @WOLFI). Furthermore, it is now indicated when a building does not require a road
- Translations: FR (Thanks @Damrus le Cruel) and IT (Thanks @Alej92415) were updated

### Bug fixes
- GBG Overview: Data without entries could be shown in the history
- Translations: were not properly saved

---
 
## Version 1.1
### New
- Added a warning, when FoE Helper was detected

### Updated
- Stats: Date picker removed for line graphs - you can zoom and drag areas instead
- GBG: Map now shows what Province is hovered in the list

### Bug fixes
- Stats: Tooltip could overflow the graph

---

## Version 1.0
### New
- Notes/To Dos: Create lists for your most important plans
- GBG Stats: Guild progress is now tracked every time you open the leaderboard. It will be displayed in a chart when you click on "Stats"

### Updated
- Stats: Changed the graphs to ChartJS. You can now drag and zoom instead of selecting sections with your mouse. Data export is not a feature included with ChartJS, so this is currently gone, but will be implemented soon
- Translations: 
    - The reference string corresponding to a translated string is now saved - when the reference changes, this can be highlighted in the tool
    - When changes are stored temporarily, the updated strings will be used directly in the extension - some might need a reload though

### Bug fixes
- Technologies: A game change broke it
- GBG notifications: Work as expected again instead of sometimes doubling or just being forgotten
- Settings: Sound settings could get lost
- Settings: Menu tooltips were broken for some languages
- Settings: The Motivate/polish tracker was not added to the menu if you deactivated tracking. It now works differently

---
 
## Version 0.9
### New
- Themes! Check the settings to choose a different skin for the addon
- Game Filters! You can adjust some basic game colors in the settings now
- Change notification sound! Check the settings to choose from seven different sound effects
- Window Pop Outs: You can try an alpha version of it in the efficiency window. It will not have full functionality
- Translations: to replace weblate, a translation tool was added - it can be accessed in the Settings' language option

### Updated
- GB Calculator: Added a button at the top to easily switch views
- City Overview: New highlights for buildings that are not motivated and buildings that can be collected
- City Overview: Turn the view 90° around. Some might say this is the only true way to look at your city
- City Overview: Clicking on ascended buildings now opens a window with a list of all of them
- GBG: You can now change the time the notification shows up before a province opens in the windows settings

### Bug fixes
- City Overview: Highlighted buildings weren't always in focus

### Removed
- Any Links to FoE Helper, including city transmission
- Notes: They relied on the website for storage, so the had to go for now. We'll look for other options, but they will likely not be synced between different devices