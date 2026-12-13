# Verificación de 100 cartas al azar

Cada carta sale de los 16 sets que carga el juego, repartidas por turnos.
Cada acción, disparo, coste y palabra clave de su texto busca una prueba en
`index.html` y `js/*.js`. «Sin evidencia» = hay que mirarla a mano.
No es una prueba de que el efecto salga mal, ni de que salga bien.

## Revisión a mano de este lote (10/12/2026)

**Corregido**: «return target nonland permanent to its owner's hand» no hacía nada
(`index.html` `applySpell`). Ahora devuelve la carta a la mano de su dueño y, si el
texto dice «you control», a la tuya. 4 pruebas nuevas en `tests/rules.mjs`.

**Corregido**: `blight` (24 cartas, ECL). La capa `js/rules_blight.js` pone los
contadores -1/-1 en una criatura tuya, como coste o como efecto, y resuelve el
«If you do» de la carta. 16 pruebas nuevas en `tests/rules.mjs`.

**Corregido**: `ninjutsu` (18 cartas, NEO). La capa `js/rules_ninjutsu.js` pone un botón
«忍» en la carta de la mano durante tu fase de combate: paga el coste, devuelve un
atacante tuyo a la mano y la carta entra girada y atacando. 8 pruebas nuevas en
`tests/rules.mjs`.

**Corregido**: «costs {N} less to cast» (123 cartas). `js/rules_cost.js` rebaja el maná
genérico antes de cobrar: rebajas fijas, «for each <tipo> you control», «for each
<tipo> card in your graveyard» e «if you control a/an <tipo>». Lee 73 de las 123.
12 pruebas nuevas en `tests/rules.mjs`.

**Corregido**: `channel` (23 cartas, NEO) y `unearth` (20 cartas, BRO).
`js/rules_activate.js` pone un botón «⇢» en la mano para Channel (paga, descarta la
carta y resuelve el efecto) y un botón «⚰» en el cementerio para Unearth (vuelve al
campo con prisa y se exilia al empezar el turno siguiente). Lee 21 de las 23 de Channel
(Roaring Earth y Shigeki piden {X}). 9 pruebas nuevas en `tests/rules.mjs`.

**Corregido**: `prototype` (18 cartas, BRO) y `reconfigure` (14 cartas, NEO).
`js/rules_proto.js` pone un botón «⧉» en la mano para lanzar por el coste y el tamaño
prototipo, y un botón «⚙» en tu artefacto criatura para anexarlo a una criatura tuya
o soltarlo. 8 pruebas nuevas en `tests/rules.mjs`.

**Sin corregir** (la palabra no está en el motor, así que la carta pierde parte de su texto):

- `for mirrodin!` (10 cartas, ONE): la ficha Rebel y el equipo anexado al entrar.
- `compleated` (8 cartas, ONE): pagar con vida da dos contadores de lealtad menos.
- `hideaway` (5 cartas, SNC): mirar las N de arriba y desterrar una boca abajo.

### 10/12/2026, 19:45:22 · 100 cartas de 16 sets (semilla 424242)

Sets: BRO (7), DMU (7), DOM (7), DSK (7), ECL (6), ELD (6), FDN (6), GRN (6), IKO (6), NEO (6), ONE (6), RNA (6), SNC (6), THB (6), WAR (6), WOE (6)

| Carta | Set | Tipo | Texto | Sin evidencia en el motor |
|---|---|---|---|---|
| Surge Engine | BRO | Artifact Creature — Construct | Defender {U}: This creature loses defender and gains "This creature can't be blocked." {2}{U}: This creature becomes blue and has base power and toughness 5/4. Activate only if this creature doesn't h | — |
| Phyrexian Missionary | DMU | Creature — Phyrexian Human Cleric | Kicker {1}{B} (You may pay an additional {1}{B} as you cast this spell.) Lifelink When this creature enters, if it was kicked, return target creature card from your graveyard to your hand. | — |
| Garna, the Bloodflame | DOM | Legendary Creature — Human Warrior | Flash When Garna enters, return to your hand all creature cards in your graveyard that were put there from anywhere this turn. Other creatures you control have haste. | — |
| Popular Egotist | DSK | Creature — Human Rogue | {1}{B}, Sacrifice another creature or enchantment: This creature gains indestructible until end of turn. Tap it. (Damage and effects that say "destroy" don't destroy it.) Whenever you sacrifice a perm | — |
| Vibrance | ECL | Creature — Elemental Incarnation | When this creature enters, if {R}{R} was spent to cast it, this creature deals 3 damage to any target. When this creature enters, if {G}{G} was spent to cast it, search your library for a land card, r | — |
| Skullknocker Ogre | ELD | Creature — Ogre | Whenever this creature deals damage to an opponent, that player discards a card at random. If the player does, they draw a card. | — |
| Crossway Troublemakers | FDN | Creature — Vampire | Attacking Vampires you control have deathtouch and lifelink. (Any amount of damage they deal to a creature is enough to destroy it. Damage dealt by those creatures also causes their controller to gain | — |
| Kraul Harpooner | GRN | Creature — Insect Warrior | Reach Undergrowth — When this creature enters, choose up to one target creature you don't control with flying. This creature gets +X/+0 until end of turn, where X is the number of creature cards in yo | — |
| Gemrazer | IKO | Creature — Beast | Mutate {1}{G}{G} (If you cast this spell for its mutate cost, put it over or under target non-Human creature you own. They mutate into the creature on top plus all abilities from under it.) Reach, tra | — |
| Nashi, Moon Sage's Scion | NEO | Legendary Creature — Rat Ninja | Ninjutsu {3}{B} ({3}{B}, Return an unblocked attacker you control to hand: Put this card onto the battlefield from your hand tapped and attacking.) Whenever Nashi deals combat damage to a player, exil | palabra clave: ninjutsu |
| Hexgold Halberd | ONE | Artifact — Equipment | For Mirrodin! (When this Equipment enters, create a 2/2 red Rebel creature token, then attach this to it.) During your turn, equipped creature has first strike and trample. Equip {2}{R} | palabra clave: for mirrodin! |
| Carrion Imp | RNA | Creature — Imp | Flying When this creature enters, you may exile target creature card from a graveyard. If you do, you gain 2 life. | — |
| A Little Chat | SNC | Instant | Casualty 1 (As you cast this spell, you may sacrifice a creature with power 1 or greater. When you do, copy this spell.) Look at the top two cards of your library. Put one of them into your hand and t | — |
| Threnody Singer | THB | Creature — Siren | Flash Flying When this creature enters, target creature an opponent controls gets -X/-0 until end of turn, where X is your devotion to blue. (Each {U} in the mana costs of permanents you control count | — |
| Kraul Stinger | WAR | Creature — Insect Assassin | Deathtouch | — |
| Living Lectern | WOE | Artifact Creature — Construct | {1}, Sacrifice this creature: Draw a card. Create a Sorcerer Role token attached to up to one other target creature you control. Activate only as a sorcery. (If you control another Role on it, put tha | — |
| Tomakul Honor Guard | BRO | Creature — Human Soldier | Ward {2} (Whenever this creature becomes the target of a spell or ability an opponent controls, counter it unless that player pays {2}.) | — |
| Elas il-Kor, Sadistic Pilgrim | DMU | Legendary Creature — Phyrexian Kor Cleric | Deathtouch Whenever another creature you control enters, you gain 1 life. Whenever another creature you control dies, each opponent loses 1 life. | — |
| Song of Freyalise | DOM | Enchantment — Saga | (As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.) I, II — Until your next turn, creatures you control gain "{T}: Add one mana of any color." III — Put a +1/+1 co | — |
| Osseous Sticktwister | DSK | Artifact Creature — Scarecrow | Lifelink Delirium — At the beginning of your end step, if there are four or more card types among cards in your graveyard, each opponent may sacrifice a nonland permanent of their choice or discard a  | — |
| Shadow Urchin | ECL | Creature — Ouphe | Whenever this creature attacks, blight 1. (Put a -1/-1 counter on a creature you control.) Whenever a creature you control with one or more counters on it dies, exile that many cards from the top of y | blight, palabra clave: blight |
| Korvold, Fae-Cursed King | ELD | Legendary Creature — Dragon Noble | Flying Whenever Korvold enters or attacks, sacrifice another permanent. Whenever you sacrifice a permanent, put a +1/+1 counter on Korvold and draw a card. | — |
| Make Your Move | FDN | Instant | Destroy target artifact, enchantment, or creature with power 4 or greater. | — |
| Nightveil Predator | GRN | Creature — Vampire | Flying, deathtouch Hexproof (This creature can't be the target of spells or abilities your opponents control.) | — |
| Slitherwisp | IKO | Creature — Elemental Nightmare | Flash Whenever you cast another spell that has flash, you draw a card and each opponent loses 1 life. | — |
| Sokenzan, Crucible of Defiance | NEO | Legendary Land | {T}: Add {R}. Channel — {3}{R}, Discard this card: Create two 1/1 colorless Spirit creature tokens. They gain haste until end of turn. This ability costs {1} less to activate for each legendary creatu | — |
| Pestilent Syphoner | ONE | Creature — Phyrexian Insect | Flying Toxic 1 (Players dealt combat damage by this creature also get a poison counter.) | — |
| Sunder Shaman | RNA | Creature — Giant Shaman | This creature can't be blocked by more than one creature. Whenever this creature deals combat damage to a player, destroy target artifact or enchantment that player controls. | — |
| Security Rhox | SNC | Creature — Rhino Warrior | You may pay {R}{G} rather than pay this spell's mana cost. Spend only mana produced by Treasures to cast it this way. | — |
| Woe Strider | THB | Creature — Horror | When this creature enters, create a 0/1 white Goat creature token. Sacrifice another creature: Scry 1. Escape—{3}{B}{B}, Exile four other cards from your graveyard. (You may cast this card from your g | — |
| Toll of the Invasion | WAR | Sorcery | Target opponent reveals their hand. You choose a nonland card from it. That player discards that card. Amass Zombies 1. (Put a +1/+1 counter on an Army you control. It's also a Zombie. If you don't co | — |
| Collector's Vault | WOE | Artifact | {2}, {T}: Draw a card, then discard a card. Create a Treasure token. (It's an artifact with "{T}, Sacrifice this token: Add one mana of any color.") | — |
| Roc Hunter | BRO | Creature — Human Soldier | Reach | — |
| Soul of Windgrace | DMU | Legendary Creature — Cat Avatar | Whenever Soul of Windgrace enters or attacks, you may put a land card from a graveyard onto the battlefield tapped under your control. {G}, Discard a land card: You gain 3 life. {1}{R}, Discard a land | — |
| Soul Salvage | DOM | Sorcery | Return up to two target creature cards from your graveyard to your hand. | — |
| Appendage Amalgam | DSK | Enchantment Creature — Horror | Flash Whenever this creature attacks, surveil 1. (Look at the top card of your library. You may put it into your graveyard.) | — |
| Personify | ECL | Instant | Exile target creature you control, then return that card to the battlefield under its owner's control. Create a 1/1 colorless Shapeshifter creature token with changeling. (It's every creature type.) | — |
| Spinning Wheel | ELD | Artifact | {T}: Add one mana of any color. {5}, {T}: Tap target creature. | — |
| Rakdos Guildgate | FDN | Land — Gate | This land enters tapped. {T}: Add {B} or {R}. | — |
| Wary Okapi | GRN | Creature — Antelope | Vigilance | — |
| Garrison Cat | IKO | Creature — Cat | When this creature dies, create a 1/1 white Human Soldier creature token. | — |
| Asari Captain | NEO | Creature — Human Samurai | Haste Whenever a Samurai or Warrior you control attacks alone, it gets +1/+0 until end of turn for each Samurai or Warrior you control. | — |
| Gulping Scraptrap | ONE | Creature — Phyrexian Horror | When this creature enters or dies, proliferate. (Choose any number of permanents and/or players, then give each another counter of each kind already there.) | — |
| Breeding Pool | RNA | Land — Forest Island | ({T}: Add {G} or {U}.) As this land enters, you may pay 2 life. If you don't, it enters tapped. | — |
| Majestic Metamorphosis | SNC | Instant | Until end of turn, target artifact or creature becomes a 4/4 Angel artifact creature and gains flying. Draw a card. | — |
| Underworld Fires | THB | Sorcery | Underworld Fires deals 1 damage to each creature and each planeswalker. If a permanent dealt damage this way would die this turn, exile it instead. | — |
| Callous Dismissal | WAR | Sorcery | Return target nonland permanent to its owner's hand. Amass Zombies 1. (Put a +1/+1 counter on an Army you control. It's also a Zombie. If you don't control an Army, create a 0/0 black Zombie Army crea | — |
| Redcap Gutter-Dweller | WOE | Creature — Goblin Warrior | Menace When this creature enters, create two 1/1 black Rat creature tokens with "This token can't block." At the beginning of your upkeep, you may sacrifice another creature. If you do, put a +1/+1 co | — |
| Hostile Negotiations | BRO | Instant | Exile the top three cards of your library in a face-down pile, then exile the top three cards of your library in another face-down pile. Look at the cards in each pile, then turn a pile of your choice | — |
| Talas Lookout | DMU | Creature — Human Pirate | Flying When this creature dies, look at the top two cards of your library. Put one of them into your hand and the other into your graveyard. | — |
| Jaya Ballard | DOM | Legendary Planeswalker — Jaya | +1: Add {R}{R}{R}. Spend this mana only to cast instant or sorcery spells. +1: Discard up to three cards, then draw that many cards. −8: You get an emblem with "You may cast instant and sorcery spells | — |
| Acrobatic Cheerleader | DSK | Creature — Human Survivor | Survival — At the beginning of your second main phase, if this creature is tapped, put a flying counter on it. This ability triggers only once. | — |
| Gutsplitter Gang | ECL | Creature — Goblin Berserker | At the beginning of your first main phase, you may blight 2. If you don't, you lose 3 life. (To blight 2, put two -1/-1 counters on a creature you control.) | blight, palabra clave: blight |
| Maraleaf Rider | ELD | Creature — Elf Knight | Sacrifice a Food: Target creature blocks this creature this turn if able. | — |
| Forest | FDN | Basic Land — Forest | ({T}: Add {G}.) | — |
| Demotion | GRN | Enchantment — Aura | Enchant creature Enchanted creature can't block, and its activated abilities can't be activated. | — |
| Luminous Broodmoth | IKO | Creature — Insect | Flying Whenever a creature you control without flying dies, return it to the battlefield under its owner's control with a flying counter on it. | — |
| Twisted Embrace | NEO | Enchantment — Aura | Enchant artifact or creature you control When this Aura enters, destroy target creature or planeswalker an opponent controls. As long as enchanted permanent is a creature, it gets +1/+1. | — |
| Mirran Safehouse | ONE | Artifact | As long as this artifact is on the battlefield, it has all activated abilities of all land cards in all graveyards. | — |
| Godless Shrine | RNA | Land — Plains Swamp | ({T}: Add {W} or {B}.) As this land enters, you may pay 2 life. If you don't, it enters tapped. | — |
| Fight Rigging | SNC | Enchantment | Hideaway 5 (When this enchantment enters, look at the top five cards of your library, exile one face down, then put the rest on the bottom in a random order.) At the beginning of combat on your turn,  | palabra clave: hideaway |
| Hyrax Tower Scout | THB | Creature — Human Scout | When this creature enters, untap target creature. | — |
| Jace's Triumph | WAR | Sorcery | Draw two cards. If you control a Jace planeswalker, draw three cards instead. | — |
| Tangled Colony | WOE | Creature — Rat | This creature can't block. When this creature dies, create X 1/1 black Rat creature tokens with "This token can't block," where X is the amount of damage dealt to it this turn. | — |
| Aeronaut Cavalry | BRO | Creature — Human Soldier | Flying When this creature enters, put a +1/+1 counter on another target Soldier you control. | — |
| The Raven Man | DMU | Legendary Creature — Human Wizard | At the beginning of each end step, if a player discarded a card this turn, create a 1/1 black Bird creature token with flying and "This token can't block." {3}{B}, {T}: Each opponent discards a card.  | — |
| The Mending of Dominaria | DOM | Enchantment — Saga | (As this Saga enters and after your draw step, add a lore counter. Sacrifice after III.) I, II — Mill two cards, then you may return a creature card from your graveyard to your hand. III — Return all  | — |
| Balemurk Leech | DSK | Creature — Leech | Eerie — Whenever an enchantment you control enters and whenever you fully unlock a Room, each opponent loses 1 life. | — |
| Gloom Ripper | ECL | Creature — Elf Assassin | When this creature enters, target creature you control gets +X/+0 until end of turn and up to one target creature an opponent controls gets -0/-X until end of turn, where X is the number of Elves you  | — |
| Reave Soul | ELD | Sorcery | Destroy target creature with power 3 or less. | — |
| Izzet Guildgate | FDN | Land — Gate | This land enters tapped. {T}: Add {U} or {R}. | — |
| Siege Wurm | GRN | Creature — Wurm | Convoke (Your creatures can help cast this spell. Each creature you tap while casting this spell pays for {1} or one mana of that creature's color.) Trample | — |
| Obosh, the Preypiercer | IKO | Legendary Creature — Hellion Horror | Companion — Your starting deck contains only cards with odd mana values and land cards. (If this card is your chosen companion, you may put it into your hand from outside the game for {3} as a sorcery | — |
| Reckoner Bankbuster | NEO | Artifact — Vehicle | This Vehicle enters with three charge counters on it. {2}, {T}, Remove a charge counter from this Vehicle: Draw a card. Then if there are no charge counters on this Vehicle, create a Treasure token an | — |
| Nissa, Ascended Animist | ONE | Legendary Planeswalker — Nissa | Compleated ({G/P} can be paid with {G} or 2 life. For each {G/P} paid with life, this planeswalker enters with two fewer loyalty counters.) +1: Create an X/X green Phyrexian Horror creature token, whe | palabra clave: compleated |
| Dovin's Automaton | RNA | Artifact Creature — Homunculus | As long as you control a Dovin planeswalker, this creature gets +2/+2 and has vigilance. (Attacking doesn't cause it to tap.) | — |
| Metropolis Angel | SNC | Creature — Angel Soldier | Flying Whenever you attack with one or more creatures with counters on them, draw a card. | — |
| Mogis's Favor | THB | Enchantment — Aura | Enchant creature Enchanted creature gets +2/-1. Escape—{2}{B}, Exile two other cards from your graveyard. (You may cast this card from your graveyard for its escape cost.) | — |
| Lazotep Reaver | WAR | Creature — Zombie Beast | When this creature enters, amass Zombies 1. (Put a +1/+1 counter on an Army you control. It's also a Zombie. If you don't control an Army, create a 0/0 black Zombie Army creature token first.) | — |
| Tanglespan Lookout | WOE | Creature — Satyr | Whenever an Aura you control enters, draw a card. | — |
| Simian Simulacrum | BRO | Artifact Creature — Ape | When this creature enters, put two +1/+1 counters on target creature you control. Unearth {2}{G}{G} ({2}{G}{G}: Return this card from your graveyard to the battlefield. It gains haste. Exile it at the | — |
| Aether Channeler | DMU | Creature — Human Wizard | When this creature enters, choose one — • Create a 1/1 white Bird creature token with flying. • Return another target nonland permanent to its owner's hand. • Draw a card. | — |
| Adamant Will | DOM | Instant | Target creature gets +2/+2 and gains indestructible until end of turn. (Damage and effects that say "destroy" don't destroy it.) | — |
| Ragged Playmate | DSK | Artifact Creature — Toy | {1}, {T}: Target creature with power 2 or less can't be blocked this turn. | — |
| Bitterbloom Bearer | ECL | Creature — Faerie Rogue | Flash Flying At the beginning of your upkeep, you lose 1 life and create a 1/1 blue and black Faerie creature token with flying. | — |
| Locthwain Gargoyle | ELD | Artifact Creature — Gargoyle | {4}: This creature gets +2/+0 and gains flying until end of turn. | — |
| Stab | FDN | Instant | Target creature gets -2/-2 until end of turn. | — |
| Candlelight Vigil | GRN | Enchantment — Aura | Enchant creature Enchanted creature gets +3/+2 and has vigilance. | — |
| Chevill, Bane of Monsters | IKO | Legendary Creature — Human Rogue | Deathtouch At the beginning of your upkeep, if your opponents control no permanents with bounty counters on them, put a bounty counter on target creature or planeswalker an opponent controls. Whenever | — |
| Unforgiving One | NEO | Creature — Spirit | Menace (This creature can't be blocked except by two or more creatures.) Whenever this creature attacks, return target creature card with mana value X or less from your graveyard to the battlefield, w | — |
| Escaped Experiment | ONE | Artifact Creature — Phyrexian Beast | Whenever this creature attacks, target creature an opponent controls gets -X/-0 until end of turn, where X is the number of artifacts you control. | — |
| Spawn of Mayhem | RNA | Creature — Demon | Spectacle {1}{B}{B} (You may cast this spell for its spectacle cost rather than its mana cost if an opponent lost life this turn.) Flying, trample At the beginning of your upkeep, this creature deals  | — |
| Even the Score | SNC | Instant | This spell costs {U}{U}{U} less to cast if an opponent has drawn four or more cards this turn. Draw X cards. | coste menos |
| Nessian Wanderer | THB | Creature — Satyr Scout | Constellation — Whenever an enchantment you control enters, look at the top three cards of your library. You may reveal a land card from among them and put that card into your hand. Put the rest on th | — |
| Parhelion II | WAR | Legendary Artifact — Vehicle | Flying, first strike, vigilance Whenever Parhelion II attacks, create two 4/4 white Angel creature tokens with flying and vigilance that are attacking. Crew 4 (Tap any number of creatures you control  | — |
| Tough Cookie | WOE | Artifact Creature — Food Golem | When this creature enters, create a Food token. (It's an artifact with "{2}, {T}, Sacrifice this token: You gain 3 life.") {2}{G}: Until end of turn, target noncreature artifact you control becomes a  | — |
| Loran, Disciple of History | BRO | Legendary Creature — Human Artificer | Whenever Loran or another legendary creature you control enters, return target artifact card from your graveyard to your hand. | — |
| Shore Up | DMU | Instant | Target creature you control gets +1/+1 and gains hexproof until end of turn. Untap it. (It can't be the target of spells or abilities your opponents control.) | — |
| Blink of an Eye | DOM | Instant | Kicker {1}{U} (You may pay an additional {1}{U} as you cast this spell.) Return target nonland permanent to its owner's hand. If this spell was kicked, draw a card. | — |
| Possessed Goat | DSK | Creature — Goat | {3}, Discard a card: Put three +1/+1 counters on this creature and it becomes a black Demon in addition to its other colors and types. Activate only once. | — |

100 cartas, 7 con algo que mirar.
