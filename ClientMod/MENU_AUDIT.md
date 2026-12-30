# Neuron 26.4 menu and button audit

This inventory follows the local Fabric client from launch through a multiplayer session. **Modified** means Neuron replaces the screen, layout or action. **Inaccessible** means there is no route to that control in the normal Neuron flow. **Unmodified** means Minecraft or an external provider draws and handles it. A disabled or conditional button stays with its screen and the condition appears in the last column.

Settings, Skin and Accessibility share a character preview against the selected landscape. Neuron styles the option buttons and sliders on its own screens. Minecraft still handles their input, tooltips and narration. The pause menu itself remains vanilla.

On linked servers, **E** follows the inventory binding and opens a non-pausing field menu. The cursor is free, the background uses the configured menu blur, and Screen Effects controls the subtle camera drift. **E** or **Esc** returns to play. The System Panel remains available through **M**. Containers and server-controlled mounted inventory keep their original input.

| Field menu | Actions |
|---|---|
| Profile | Character, Equipment, Items, Skin |
| Inventory | Open the native survival or creative inventory directly |
| Skills | Skill trees, up to three discipline shortcuts and Abilities when supplied. Character is available if no skills are present. |
| World | Up to two server shortcuts, System for all server panels, Connection, Log out with confirmation |
| Settings | Display, Sound, Controls, Accessibility, All settings |

Back collapses the shortcut column. Arrow keys or the D-pad move focus. Enter or confirm activates the focused button.

Checked against the local client sources, Minecraft Java 26.4 screen classes and English option labels. This is a static inventory. Repeating rows such as individual servers, packs, trades, game rules and server-authored choices are listed by their template. Mods, account permissions, platform and server data can change those rows at runtime. Display-only graphics and loading messages are identified where they could be mistaken for buttons.

## Modified

| Screen or section | Buttons and controls | Behavior |
|---|---|---|
| Link sequence | Space, Enter, Escape | Skip the animation. TOUCH, SIGHT, HEARING, SMELL, TASTE and OK are indicators. |
| Themes | MonoChrome, Neon Green, Neuron, Sunset, Orchid, Continue, Apply, Cancel, Escape, Use for session | Appears after linking when there is no saved choice. Continue saves the first choice. From Settings, Apply saves and Cancel or Escape discards the preview. Use for session appears if saving fails. |
| Home | Cartridges, Settings | Cartridges opens the directory directly. Availability follows the client multiplayer check, which the bundled No Chat Restrictions mod changes by default. Settings replaces Options. |
| Cartridges · empty | Blank cartridge, + Add Server, Back | A malformed directory disables adding until the file is repaired. |
| Cartridges · saved | Previous, Next, Neighboring cartridge, Center cartridge, Connect, Edit, + Add Server, Back | Scroll or use arrows, A/D or numpad 4/6. The status is advisory. Center activates the entry. Zero Distortion Effects disables sliding, turning and idle sway. |
| Add Server | Server name, Server address, Save, Cancel | Enter saves a focused field's form. Only the two fields are needed. |
| Edit Server | Server name, Server address, Forget trust, Save, Remove, Cancel | Renaming preserves trust. Address changes clear it. Forget trust appears only for remembered networks and requires confirmation. |
| Network approval | Trust network, Cancel | First connection only. The address and abbreviated network ID appear alongside the mod reporting and pack notice. The same identity across floors and instances needs no new prompt. |
| Settings | Video, Sound, Mouse, Controls, Skin, Accessibility, More settings, Themes, Back | Opens from Home or the pause menu. Hover or keyboard focus draws a line to the player. |
| More settings | Field of View, Language, Chat, Resource packs, Online, Telemetry, Credits, Play, Downloads, Back | Downloads requires disconnection. Telemetry requires permission. |
| Play | Neuron HUD, Edit HUD layout, Position, Compact, Cinematics, Server audio, DualSense, Back | Local preferences |
| HUD editor | Vitals, Objective, Target, Skills, Clock, scale, reset, back | Drag to move and right-click to toggle visibility. |
| DualSense | Controller, Resistance, Rumble, Dead zone, Look speed, Status, Display & audio, Back | Status triggers a test pulse with rumble enabled. |
| Downloads | Previous, Next, Clear cache, Confirm clear, Back | Known server pack entries only. |
| In-game System | Character, Equipment, Inventory, Skill trees, Skills, Diagnostics, Settings, Logout, server panels, paging, Back | M on a verified connection. Server content varies by stage. The vanilla inventory remains available. |
| Skill trees | General, Sword, Archery, Claymore, nodes, Spend 1 pt, zoom out, Fit, zoom in, Back | Select a stat node and spend a point with the button or Enter/Cross. Brain checks the purchase. Select a weapon on the right to zoom into its horizontal track. Arrows or D-pad move between skills. Q/E or L1/R1 change tracks. Drag to pan and scroll to zoom. General or Escape returns to the map. Unique requirements stay hidden. |
| Sound · 1 | Master Volume, Music, Jukebox/Note Blocks, Weather, Blocks, Hostile Mobs, Friendly Mobs, Next, Back | Volume sliders. Next advances through three pages. |
| Sound · 2 | Players, Ambient/Environment, Narrator/Voice, UI, Device, Closed Captions, Directional Audio, Next, Back | Device choices depend on available outputs. |
| Sound · 3 | Music Frequency, Music Toast, Next, Back | Next returns to page one. |
| Mouse | Sensitivity, Scroll Sensitivity, Discrete Scrolling, Invert Mouse X, Invert Mouse Y, Allow Cursor Changes, Back | Changes Minecraft preferences. |
| Controls | Bindings, Behavior, Previous, Next, Back | Six rows per page. Wheel changes pages. The keyboard diagram highlights keys and has no clickable keycaps. |
| Controls · editing | Binding row, Press a key, Mouse button, Backspace to unbind, Escape to cancel, R to reset one row | Shows conflicts in tooltips. Rows use the installed key mappings. |
| Bindings · movement | Walk Forward, Walk Backward, Strafe Left, Strafe Right, Jump, Sneak, Sprint | Each mapping has its own assignment and reset button. |
| Bindings · gameplay | Attack/Destroy, Use Item/Place Block, Pick Block, Drop Selected Item, Swap Item With Off Hand, Repeat Recipe/Trade, Select On Hotbar | Individual bindings. |
| Bindings · inventory | Open/Close Inventory, Hotbar Slot 1, Hotbar Slot 2, Hotbar Slot 3, Hotbar Slot 4, Hotbar Slot 5, Hotbar Slot 6, Hotbar Slot 7, Hotbar Slot 8, Hotbar Slot 9, Save Hotbar Activator, Load Hotbar Activator | Saved hotbars depend on Creative access. |
| Bindings · menus and social | Advancements, Open Chat, Open Command, List Players, Friends, Other Players, Social Interactions Screen, Quick Actions | Availability follows the active key mapping list. |
| Bindings · display | Take Screenshot, Toggle Fullscreen, Toggle GUI, Toggle Perspective, Toggle Cinematic Camera, Highlight Players, Toggle Spectator Shader Effects | Effects depend on game state. |
| Bindings · debug tools | Debug Modifier Key, Debug Options, Toggle Overlay, Clear Chat, Copy Location, Copy Data, Debug Crash, Dump Dynamic Textures, Dump Version Info, Open Environment Attribute Options, Toggle Lost Focus Pause, Toggle Improved Transparency, Lightmap Texture | Names from 26.4. Listing a binding does not invoke its action. |
| Bindings · diagnostics | FPS Charts, Network Charts, Profiling Chart, Start/Stop Profiling, Reload Chunks, Reload Resource Packs, Show Advanced Tooltips, Show Chunk Boundaries, Show Hitboxes, Cycle Spectator, Game Mode Switcher | Some actions require an appropriate game mode or permission. |
| Bindings · extensions | Each mod-registered key, R | Generated from the running client. |
| Behavior | Sneak mode, Sprint mode, Attack mode, Use mode, Auto-Jump, Sprint Window, Quit Shortcuts, Operator Items Tab, Ctrl-click emulates right-click | The last option appears on macOS. |
| Skin · layers | Cape, Jacket, Left Sleeve, Right Sleeve, Left Pant Leg, Right Pant Leg, Hat | Each switch updates the profile preview immediately. A cape requires a cape texture on the account. Transparent layers may look unchanged. |
| Skin · inspection | Drag player, Rotate left, Front, Rotate right, Main hand, Back | Hover or keyboard focus reveals the chosen layer. Cape shows the back. Manual turns interrupt the animation. Arrows turn 45 degrees and Front resets the angle. Main hand updates the preference and highlighted arm. |
| Accessibility | Vision, Hearing & speech, Motion, Chat & text, Interface, Controls, Help, Back | The player fades into Minecraft’s skeleton. Hover or keyboard focus moves the camera. Controls opens the holographic keyboard. Help opens link confirmation. Back fades to the player. |
| Accessibility · Vision | High Contrast, High Contrast Block Outlines, Hide Sky Flashes, Darkness Pulsing, Glint Speed, Glint Strength | First four target the eyes. Glint targets the hand. High Contrast requires the built-in pack. |
| Accessibility · Hearing & speech | Narrator, Narrator Hotkey, Closed Captions | Mouth, hand and ear respectively. Narrator depends on platform support. |
| Accessibility · Motion | View Bobbing, Distortion Effects, FOV Effects, Damage Tilt, Panorama Scroll Speed, Rotate with Minecarts | Leg, head, eyes, chest, head and leg respectively. Minecart rotation requires the experiment in the current level. Zero Distortion Effects skips preview animation and zoom. |
| Accessibility · Chat & text | Text Background Opacity, Text Background, Chat Text Opacity, Line Spacing, Chat Delay | Opacity of the background and line spacing target the eyes. The other rows target the mouth. |
| Accessibility · Interface | Menu Background Blur, Notification Time, Monochrome Logo, Hide Splash Texts | Eyes, hand, head and head respectively. The custom title has no vanilla splash or panorama. |
| Accessibility · every category | Category heading, All categories, Escape | Return to the overview and commit pending slider changes. Escape again exits. |
| Video · Sodium | Previous mod, Mod name, Next mod, Previous page, Page name, Next page, Prev, Next, Open, Undo, Apply, Back | Name buttons advance. Four rows per view. Open delegates an external page. Back and Escape discard pending changes. |
| Video · registered options | Integer slider, Boolean toggle, Enum selector, External action | Generated from Sodium's enabled providers. Validation and disabled states come from the provider. See the optional catalog below. |

### Optional video catalog

These are option families in the local Sodium 0.9.4, Sodium Extra 0.9.9 and Sodium Extras 2.0.0 resources. The table describes the Neuron wrapper when the provider registers them. A translation can exist without a visible control. Providers may also reuse standard Video rows listed under Unmodified.

| Screen or section | Buttons and controls | Behavior |
|---|---|---|
| Sodium · General and Quality | Fullscreen Mode, Leaves, Vignette, Chunk Updates, Block Transparency Limits, Fluid Culling, Fluid Shaping, Entity Sorting, Texel Interpolation | Other shared display and quality options depend on registration. |
| Sodium · Performance and Advanced | Use Block Face Culling, Use Fog Occlusion, Use Spherical Render Fog, Use Entity Culling, Animate Only Visible Textures, CPU Render-Ahead Limit, Use Persistent Mapping, Chunk Update Threads, Use No Error Context | Some options are hardware-dependent. |
| Sodium Extra · Animations and Details | Animations, Block Animations, Particles, Each registered particle type, Beacon Beam, Limit Beacon Beam Height, Biome Colors, Enchanting Table Book, Item Frame Name Tag, Player Name Tag, Moon, Stars, Sun, Sky, Sky Colors, Cloud Height Override, Cloud Height, Cloud Distance | Particle rows are generated by identifier. |
| Sodium Extra · fog | Advanced Fog Settings, Global Fog, Single Fog, Multi Dimension Fog, Fog Shape, Fog Distance, Fog Start, Atmospheric Fog, Cloud Fog, Dimension or Boss Fog, Lava Fog, Powder Snow Fog, Water Fog, Protected Gameplay Fog, Blindness Fog, Darkness Fog, Cloud End, Environment Start, Environment End, Render Start, Render End, Sky End | Dimension-dependent rows repeat for available dimensions. |
| Sodium Extra · HUD and rendering | Show Coordinates, Show FPS, Show FPS Extended, Overlay Corner, More HUD Overlays, Steady Debug HUD, Steady Debug HUD Refresh Interval, Toasts, Advancement Toasts, Recipe Toasts, System Toasts, Tutorial Toasts, Instant Sneak, Light Updates, Use Linear Flat Color Blender, Panini Projection, Panini Quality, Panini Projection Strength, Prevent Shaders, Use Fast Random, Wayland/XWayland Fullscreen Resolution, Reduce Resolution on macOS | Platform and add-on dependent. |
| Sodium Extras · distances and lighting | Cloud Height, Entity Culling, Use Max Entity Distance, Entities Max Distance Horizontal, Entities Max Distance Vertical, Use Max Block Entity Distance, Block Entities Max Distance Horizontal, Block Entities Max Distance Vertical, True Darkness, Darkness Mode, Other Dimensions, Overworld, Skyless Dimensions, Nether, Nether Fog Brightness, End, End Fog Brightness, Block Light Only, Use Moon Phases, New Moon Brightness, Full Moon Brightness | Sodium Extras is a separate add-on from Sodium Extra. |
| Sodium Extras · HUD and performance | Display FPS, Text Gravity, Display Metrics, Text Margin, Use Text Shadow Box, Dynamic Lights, Use for Block Entities, Use for Entities, Light Updates Speed, Chunk Fade In Quality, Use Fast Chests, Use Fast Beds, Use Fog, Font Shadows, Hide JEI Until Searching, Fullscreen Mode, Borderless Fullscreen on F11, Fast Language Reload | Dependencies can hide options. |
| Sodium Extras · Zoom | Zoom, Cinematic Zoom, Mouse Sensitive, Zoom Speed, Zoom Scrolling, Zoom Smoothness in Millis, Easing Exponent, Use Quadratics, Default Zoom, Toggle Mode, Maximum FOV, Minimum FOV | Independent of the Accessibility preview camera. |

## Inaccessible

| Screen or section | Buttons and controls | Reason or alternate route |
|---|---|---|
| Vanilla title shortcuts | Language icon, Accessibility icon, Copyright and credits, Quit Game | Language and Credits live in More settings. Accessibility lives in Settings. Close the window to quit. |
| Singleplayer | Singleplayer, Search worlds, World row, Play Selected World, Create New World, Edit, Delete, Re-Create, Back | Title and world selection redirect to Home. |
| Create World | Game tab, World tab, More tab, World Name, Game Mode, Difficulty, Allow Cheats, Seed, World Type, Customize, Generate Structures, Bonus Chest, Experiments, Data Packs, Game Rules, Reset to Default, Create New World, Cancel | Local world creation has no entry point. |
| Generation and presets | Layer row, Remove Layer, Presets, Preset code, Preset row, Use Preset, Biome search, Biome row, Done, Cancel | Includes Superflat and Single Biome. |
| Creation data and rules | Experiment toggles, Details, Proceed, Back, Pack selection, Pack order, Open pack folder, Safe Mode, Go Back, Search rules, Rule value, Done, Cancel | Applies to creation. Client resource packs and server game rules are separate. |
| Edit and recovery | World Name, Reset Icon, Open World Folder, Make Backup, Open Backups Folder, Optimize World, Create Backup and Optimize, Erase Cached Data, Save, Cancel, Create Backup and Load, I Know What I'm Doing!, Attempt to Restore, Continue, Report a Bug, Back | Includes upgrade and file repair progress. |
| Local hosting | Open to LAN, Local port, Share local world, Save and Quit to Title | No integrated world to host. Multiplayer uses Disconnect. |
| Demo | Play Demo World, Reset Demo World, Delete, Cancel | No demo title buttons. |
| Realms | Minecraft Realms, Realm list, Play, Configure, Invitations, Purchase or renew | No Realms entry. Its news preference may still appear in Online. |
| Quick Play | Quick Play world, Quick Play server, Quick Play Realm | Redirected to Home. |
| Third-Party Online Play | Do not show this screen again, Proceed, Back | Neuron routes directly to Cartridges. Network approval is separate. |
| Vanilla multiplayer browser | Saved server row, LAN discovery, Move up, Move down, Join Server, Direct Connection, Add Server, Edit, Delete, Refresh, Back | Cartridges replaces this screen and uses its own directory. |
| Direct connection and native server editor | Server name, Server address, Server Resource Packs preference, Join Server, Done, Cancel | Use the cartridge editor for names and addresses. No per-entry pack prompt setting. |
| Connection and pack gates | Skip first approval, Silently replace network identity, Arbitrary server transfer, Accept invalid pack, Standard pack consent prompt for approved offers | Network approval and a fresh proof precede mod reports and packs. Invalid offers and transfers disconnect. |
| Vanilla Controls shortcuts | Mouse Settings inside Controls, Reset Keys for all rows | Open Mouse from Settings. Reset one binding at a time with R. |
| Standard Sodium shell | Sidebar shortcuts, Search, Donation link | The Neuron wrapper uses provider and page selectors. Recovery dialogs and external pages can remain native. |

## Unmodified

| Screen or section | Buttons and controls | Availability or destination |
|---|---|---|
| First-launch onboarding | Narrator, Music & Sounds, Accessibility, Language, Continue | Minecraft draws this page. Accessibility opens the new panel. Music & Sounds here opens the native sound page with the Sound options above and Done. |
| Connection and configuration | Cancel, Acknowledge, Disconnect, Back to Server List, Back to Title Screen, Open Report Directory, Report to Server | Shown by stage, server code of conduct and disconnect reason. Return routes pass through Neuron. |
| Confirmation and notices | Yes, No, Open in Browser, Copy to Clipboard, Copy Link, Cancel, Back, Done, Continue | Includes Remove, external links, privacy and file warnings. |
| Video · quality without Sodium | Graphics, Biome Blend, Render Distance, Chunk Update Priority, Simulation Distance, Ambient Occlusion, Clouds, Particles, Mipmap Levels, Entity Shadows, Entity Distance, Menu Background Blur, Cloud Range, Cutout Leaves, Weather Radius, Texture Filtering, Anisotropy, Improved Fog, Improved Transparency | Native video fallback. |
| Video · display without Sodium | Max Framerate, VSync, Inactivity FPS Limit, GUI Scale, Fullscreen, Exclusive Fullscreen, Exclusive Fullscreen Mode, Brightness, Graphics API, Prefer DXGI Present, macOS Fullscreen Menu Visibility | Platform, GPU and monitor dependent. |
| Video · preferences and warnings | Autosave Indicator, Vignette, Attack Indicator, Chunk Fade In, Done, Continue Without Support, Take Me Back | Native graphics warning and restart notices may appear. |
| Provider dialogs | Configuration recovery, Keep, Revert Now, External page actions | Handled by installed add-ons. |
| Language | Search, Language row, Font Settings, Done | Language changes may reload resources. |
| Font Settings | Force Unicode Font, Japanese Glyph Variants, Done | Opens from Language. |
| Chat Settings | Chat visibility, Colors, Web Links, Prompt on Links, Chat Text Opacity, Text Background Opacity, Chat Text Size, Line Spacing, Chat Delay, Width, Focused Height, Unfocused Height, Narrator, Command Suggestions, Hide Matched Names, Reduced Debug Info, Only Show Secure Chat, Save Unsent Chats, Done | Shared preferences also update Accessibility. |
| Resource packs | Search, Available pack, Selected pack, Enable, Disable, Move up, Move down, Drop files, Confirm import, Confirm incompatible version, Open Pack Folder, Done | Client pack management is separate from automatic server packs. |
| Online | Allow Server Listings, Realms News & Invites, Friends List, Allow Requests, In-Game Notification, Turn ON, Turn OFF, Microsoft account link, Done | Account availability applies. |
| Telemetry | Privacy Statement, Give Feedback, View My Data, Additional data opt-in, Done | Entry disabled when telemetry is unavailable. |
| Credits and Attribution | Credits, Attribution, Licenses, Done, Escape credits | Native credits viewer and web links. |
| Pause | Back to Game, Advancements, Statistics, Friends, Other Players, Give Feedback, Report Bugs, Options, World Options, Disconnect | Options routes to Neuron. Other actions depend on the session. |
| World Options | Difficulty, Lock World Difficulty, Allow Cheats, Command Access, Default Game Mode, Personal Game Mode, Force Game Mode, Edit Game Rules, Multiplayer, Restrictions, Apply Changes, Cancel | Server policy, operator rights and hardcore mode determine what can be changed. |
| Rules and restrictions | Search, Game rule row, Toggle value, Numeric value, Confirm changes, Done, Cancel | Server-dependent. |
| Server menus | Custom Options, Server Links, Quick Actions, Dialog row, Text field, Checkbox, Numeric range, Choice, Action button, Back, Exit | Titles, choices, number of inputs and actions come from the server. Includes waiting and rejection screens. |
| Advancements and Statistics | Advancement tabs, Pan tree, General, Items, Mobs, Sort column, Done | Generated entries follow progress and server data. |
| Friends | Friends, Requests, Friend row, Request row, Accept, Decline, Remove Friend, Confirm, Cancel | Requires an enabled friends list. |
| Other Players | All, Muted, Blocked, Search, Sort Players, Player row, Mute, Unmute, Send Friend Request, Cancel Friend Request, Remove Friend, Report, Edit Report, Done, Cancel | Depends on account and player state. |
| Player reporting | Chat Messages, Player Name, Player Skin, Select messages, Select Report Category, Reason row, Learn About Reporting, Comments, Send Report, Save as Draft, Continue Editing, Leave and Discard Report, Back, Cancel, Done | Reporting service availability applies. |
| Gameplay chat and sleep | Message box, History, Command suggestions, Send, Clickable messages, Leave Bed | Message actions come from content and chat settings. |
| Death and ending | Respawn, Spectate World, Title Screen, Confirm quit, Cancel, Skip credits | Depends on the world and game mode. |
| Inventory and crafting | Inventory slots, Equipment slots, Offhand, Hotbar, Crafting grid, Result, Recipe book, Category tabs, Search, Craftable filter, Previous page, Next page, Recipe, Variant | Applies to player inventory and crafting tables. |
| Creative and spectator | Category tabs, Search Items, Saved Hotbars, Inventory tab, Destroy Item, Spectator target, Game Mode Switcher | Permission and mode dependent. |
| Storage and mounts | Container slots, Shulker box slots, Hopper slots, Dispenser or dropper slots, Horse slots, Nautilus slots, Mount equipment | Repeated item actions follow the open container. |
| Cooking and automation | Input, Fuel, Output, Recipe book, Smeltable filter, Blastable filter, Smokable filter, Brewing slots, Crafter slot toggles, Jukebox queue | Applies to furnaces, smokers, brewing stands, crafters and jukeboxes. |
| Workstations | Anvil name, Repair inputs, Grindstone inputs, Smithing template, Smithing inputs, Cartography inputs, Loom pattern, Stonecutter recipe, Enchantment choice, Result | Each station supplies its own slots and choices. |
| Trading and beacon | Trade row, Trade inputs, Trade result, Primary Power, Secondary Power, Payment slot, Confirm, Cancel | Generated by the merchant or beacon. |
| Books and signs | Previous page, Next page, Page text, Sign, Title, Sign and Close, Take Book, Sign text, Done, Cancel | Includes lecterns and hanging signs. |
| Command blocks | Console Command, Mode, Conditional, Triggering, Track Output, Previous Output, Done, Cancel | Operator access. Minecart variants use a subset. |
| Structure blocks | Mode, Structure Name, Relative Position, Structure Size, Detect, Include Entities, Show Invisible Blocks, Show Bounding Box, Strict Placement, Integrity, Seed, Custom Data Tag, Mirror, Rotation, Save, Load, Done, Cancel | Operator access. |
| Jigsaw and test blocks | Target Pool, Name, Target Name, Turns Into, Joint Type, Selection Priority, Placement Priority, Levels, Keep Jigsaws, Generate, Test mode, Message, Test Instance ID, Test Structure Size, Entities, Rotation, Reset and Load, Load and Run, Save Structure, Done, Cancel | Operator or test access. |
| Debug menus | Search, Overlay row, Always, In Overlay, Environment attribute row, Done | Subject to debug restrictions. |
| Progress and error screens | Cancel where available, Back, Return to Title, Quit Game | Loading terrain and generic waiting screens may only display status. Quit Game can appear after an out-of-memory error. |

## Verification

The checks in [MenuCoverageTest](https://github.com/ProjectCardinal/Neuron/blob/f837ed785d616b85bc621f64e64232aef39d4ecc/src/test/java/org/projectcardinal/neuron/MenuCoverageTest.java) compare option accessors against the installed Minecraft classes. [PreviewTest](https://github.com/ProjectCardinal/Neuron/blob/f837ed785d616b85bc621f64e64232aef39d4ecc/src/test/java/org/projectcardinal/neuron/PreviewTest.java) exercises transition timing, interruption, reduced motion and model geometry. These checks do not exercise the GPU, account services, external provider dialogs or a live multiplayer session.
