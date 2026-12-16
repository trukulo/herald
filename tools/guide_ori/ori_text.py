# -*- coding: utf-8 -*-
"""Text of the Magic Origins (ORI) guide, taken from the notes of the video guide.

PAIR, CHAPTER, MECHANICS, STEPS and the herald picks come from the analysis
in effectcraft/orivideo/script_build.py, so the PDF and the video say the same.
"""

PAIR = {'BG': ('Graveyard', 'Elves, reanimation and a full yard for spell mastery. Slow, and hard to stop.'),
 'BR': ('Removal and reach', 'Kill the blocker, attack, then burn. Black covers what red cannot kill.'),
 'RG': ('Biggest board', 'The cheapest removal plus the biggest bodies. Attack every turn.'),
 'UB': ('Control', 'Bounce, counters and cards, with a flier to finish. The most reliable blue pair.'),
 'UG': ('Ramp into fliers', 'Green holds the ground and ramps, blue draws and attacks the air.'),
 'UR': ('Spells', 'Prowess and pingers turn every trick into damage. Both colours want a full graveyard.'),
 'WB': ('Attrition', 'The best cheap removal in two colours plus drain. Every card must answer something.'),
 'WG': ('Renown', 'Both colours grow their creatures with combat damage. The ground is yours.'),
 'WR': ('Fastest start', 'One-drops, renown and burn. The fastest clock in the set.'),
 'WU': ('Air and tempo',
        'Small fliers plus cheap bounce. The pair that wins the air and never runs out of plays.')}

CHAPTER = {'B': {'answers': 'Reave Soul, Fleshbag Marauder, Languish, Flesh to Dust, Unholy Hunger',
       'creatures': "Despoiler of Souls, Fetid Imp, Graveblade Marauder, Erebos's Titan, Priest of the Blood "
                    'Rite, Kothophed',
       'does': 'Black has the best removal and the best card draw in the set, and it pays life for both. It '
               'wins by trading one for one until the other pack is empty, then drawing more cards than '
               'them. Its bodies are small, so the removal and the graveyard must do the work.',
       'line': 'Removal, drain and the graveyard.',
       'pairs': [('WB', 'Both packs answer, neither finishes fast'),
                 ('UB', 'Answers plus cards: hard to beat once it stabilises'),
                 ('BR', 'Black kills, red finishes'),
                 ('BG', 'Reanimation and a full yard for spell mastery')],
       'traps': 'Demonic Pact loses the game on the fourth trigger. Infinite Obliteration names one card in '
                'a singleton format. Tormented Thoughts costs you a creature.',
       'value': 'Read the Bones, Dark Petition, Macabre Waltz, Necromantic Summons, Nantuko Husk'},
 'G': {'answers': 'Wild Instincts, Plummet, Aerial Volley, Caustic Caterpillar, Conclave Naturalists',
       'creatures': "Honored Hierarch, Leaf Gilder, Managorger Hydra, Pharika's Disciple, Terra Stomper, "
                    "Gaea's Revenge",
       'does': 'Green has the best creatures for their cost, the only real ramp and the biggest finishers. '
               'It has almost no removal: fights, reach and artifact answers only. Two plans work: one huge '
               'creature with trample, or Elves and tokens that grow with every spell.',
       'line': 'Best bodies per mana, renown and tokens.',
       'pairs': [('WG', 'Renown on both sides: tokens, anthems and counters'),
                 ('UG', 'Green holds the ground, blue draws'),
                 ('BG', 'Green feeds the graveyard and black uses it'),
                 ('RG', 'The biggest creatures plus the cheapest removal')],
       'traps': "Reclaim costs a card and gives none. Animist's Awakening does nothing before turn five. "
                "Nissa's Revelation needs a creature on top.",
       'value': "Elvish Visionary, Elemental Bond, Zendikar's Roil, Evolutionary Leap, Llanowar Empath"},
 'R': {'answers': "Fiery Impulse, Exquisite Firecraft, Ravaging Blaze, Fiery Conclusion, Chandra's Fury",
       'creatures': 'Goblin Glory Chaser, Abbot of Keral Keep, Goblin Piledriver, Scab-Clan Berserker, Pia '
                    'and Kiran Nalaar, Shivan Dragon',
       'does': 'Red is the fastest colour and the most fragile: one-drops with renown, hasty bodies and the '
               'cheapest removal in the set. Its top end is a Dragon and a 4/5 that adds to every red '
               'source. It has no card draw except looting, so every card must deal damage, trade or finish.',
       'line': 'Speed, cheap removal and renown.',
       'pairs': [('WR', 'One-drops, renown and burn'),
                 ('UR', 'Every trick adds damage from two creatures'),
                 ('BR', 'Black covers what red cannot kill'),
                 ('RG', "Big bodies and trample: red's best pair in the set")],
       'traps': 'Smash to Smithereens answers almost nothing in Herald. Demolish kills a land and wins no '
                'game. Avaricious Dragon discards your hand every turn.',
       'value': "Magmatic Insight, Titan's Strength, Dragon Fodder, Subterranean Scout, Chandra's Ignition"},
 'U': {'answers': 'Disperse, Negate, Bone to Ash, Claustrophobia, Displacement Wave',
       'creatures': 'Faerie Miscreant, Harbinger of the Tides, Whirler Rogue, Tower Geist, Soulblade Djinn, '
                    'Mahamoti Djinn',
       'does': 'Blue has no removal that kills a creature. It has tempo: bounce, tap, counters and draw, '
               'plus the best fliers in the set. Many of its cards pay you for a full graveyard, so it wants '
               'to trade and loot early, then take over with a 5/6 flier or a Djinn that pumps the team.',
       'line': 'Tempo, small fliers and cards.',
       'pairs': [('WU', 'The pair that stalls best, and wins late'),
                 ('UB', 'Black answers what blue can only bounce'),
                 ('UR', 'Prowess and pingers turn every trick into damage'),
                 ('UG', 'Green blocks, blue draws and attacks the air')],
       'traps': "Day's Undoing ends your own turn. Deep-Sea Terror cannot attack without seven cards in the "
                'graveyard. Talent of the Telepath is a coin flip.',
       'value': "Artificer's Epiphany, Weave Fate, Jace's Sanctum, Sphinx's Tutelage, Thopter Spy Network"},
 'W': {'answers': 'Celestial Flare, Suppression Bonds, Divine Verdict, Tragic Arrogance, Hixus',
       'creatures': "Consul's Lieutenant, Topan Freeblade, Knight of the White Orchid, Knight of the "
                    "Pilgrim's Road, Kytheon's Irregulars, Serra Angel",
       'does': 'White is the colour of the small and the disciplined: cheap creatures, renown, first strike '
               'and anthems that reward a wide board. It has the best cheap fliers, the cleanest answers to '
               'one permanent and a real top end in Serra Angel. Its weakness is card draw: almost '
               'everything white does costs a card, so the pack must win before the hands are empty.',
       'line': 'Small fliers, renown and a wide board.',
       'pairs': [('WU', 'Small bodies in the air and a trick for every combat'),
                 ('WB', 'Every point you gain is a point they lose'),
                 ('WR', 'The fastest white pack: one-drops, first strike and burn'),
                 ('WG', 'Renown on both sides: the widest board in the set')],
       'traps': 'Tragic Arrogance hits your board too, so count your own permanents first. Murder '
                'Investigation needs a big body. Archangel of Tithes costs six, so it is a finisher, not an '
                'answer.',
       'value': "Valor in Akros, Sigil of the Empty Throne, Patron of the Valiant, Gideon's Phalanx, Ampryn "
                'Tactician'}}

MECHANICS = [('Renown',
  'When a renown creature deals combat damage to a player, it gets counters and stays bigger for the rest of '
  'the game. Almost 30 cards in the set have it, and white, red and green have most. The lesson is the same '
  'for all of them: attack, and the card pays you twice.'),
 ('Spell mastery',
  'A bonus if there are two or more instant and sorcery cards in your graveyard. It is the cheapest bonus in '
  'the set: one removal spell and one trick turn it on. A red or blue pack with six spells has spell mastery '
  'every game.'),
 ('Prowess',
  'The creature gets +1/+1 for every noncreature spell you cast. Play a trick and the trick does two jobs: '
  'it saves the creature and it hits for two more. Blue and red have the best ones, and they want a pack of '
  'eight or more spells.'),
 ('Thopters',
  'Small artifact fliers. Whirler Rogue, Pia and Kiran Nalaar, Thopter Engineer and Ghirapur Gearcrafter '
  'make them, and Thopter Spy Network and Ghirapur Aether Grid pay for them. A blue-red pack with six of '
  'these has an army in the air.'),
 ('Enchantments',
  'White and green have the Auras, and several cards pay for them: Blessed Spirits, Sigil of the Empty '
  'Throne, Blightcaster, Herald of the Pantheon, Starfield of Nyx. Four Auras are worth a slot. Two are a '
  'trap.'),
 ('Elves',
  "The Elf pack is real: Dwynen's Elite, Leaf Gilder, Dwynen, Sylvan Messenger and Elvish Visionary. Dwynen "
  'pumps them and Thornbow Archer drains with them. Four Elves are a plan; two are a coincidence.')]

STEPS = [('Pick the identity of each pack first',
  'Decide what each colour is before you choose cards: white renown, blue tempo, black removal, red speed, '
  'green size. Five packs that do the same thing lose to the same thing.'),
 ('Count the answers',
  'Each pack needs three or more cards that deal with a permanent you cannot attack through. Removal, '
  'counters, bounce and fights all count; an Aura counts only if the body survives.'),
 ('Fill the curve, not the best cards',
  'Eight creatures and four spells. Aim for two creatures at one or two mana, three at three or four, two at '
  'five or more, one wildcard. A pack of six five-drops does nothing until turn five.'),
 ('Check the theme, not the colour',
  'Renown, spell mastery, prowess, Thopters, Auras or Elves: pick one per pack and give it four cards. A '
  'pack with two of everything is a pack with no plan.'),
 ('Test it',
  'Save the collection in the Herald editor and run the pack tester. It reports the win rate of the ten '
  'pairs, the turn the herald lands and the bad hands. Change one card, test again.'),
 ('Change one card at a time',
  'You cannot tell what worked if you change three. The tester keeps the old numbers so you can compare '
  'before and after.')]

PICKS = ['Serra Angel',
 'Whirler Rogue',
 'Despoiler of Souls',
 'Goblin Piledriver',
 'Managorger Hydra',
 'Terra Stomper']
