// What each Lenormand card says when the question is about love, work or money,
// in Tarawing's own words and in step with lenormandDeck.js.
'use strict';

// [name, relationships, career, money]
const TOPICS = [
  ['Rider', 'News or a visit about this relationship may arrive soon.', 'A message or a new development at work is on its way.', 'Expect word about a money matter and be ready to answer.'],
  ['Clover', 'A light, lucky moment together is worth taking when it appears.', 'A brief opening at work rewards a quick, simple yes.', 'A small piece of luck helps, though it may not last.'],
  ['Ship', 'Distance, travel or a longing for more is part of this.', 'Travel, relocation or a wider market may be involved.', 'Money tied to travel or to somewhere far away is in view.'],
  ['House', 'Home life and a sense of safety together are the heart of it.', 'Your base matters: the team, the office or working from home.', 'Housing and household costs deserve the closest look.'],
  ['Tree', 'This bond grows slowly and benefits from steady care.', 'Think in seasons; a career takes root over time.', 'Slow, patient building suits your money better than haste.'],
  ['Clouds', 'Mixed signals are clouding things; ask before you assume.', 'Roles or plans are unclear; get them confirmed.', 'Wait for a clear statement of the figures before deciding.'],
  ['Snake', 'A complication or a roundabout path needs patient honesty.', 'Office politics or a detour may be in play; step carefully.', 'Look for hidden conditions in any money arrangement.'],
  ['Coffin', 'Something between you is closing so that it can change shape.', 'A role or project is ending; plan the handover.', 'Close what drains your money before starting something new.'],
  ['Bouquet', 'A kind gesture or an invitation can brighten things.', 'Appreciation or a welcome offer may come your way.', 'A gift or pleasant extra is possible; enjoy it sensibly.'],
  ['Scythe', 'A sudden, decisive moment may cut through the uncertainty.', 'A quick cut or firm decision at work is near; be prepared.', 'A sharp change in costs calls for swift trimming.'],
  ['Whip', 'The same argument keeps returning; change how you have it.', 'Repeated friction or a heavy routine needs a new method.', 'A recurring charge or money quarrel needs to be broken.'],
  ['Birds', 'Talking it over helps, once the nerves settle.', 'Meetings and chatter are busy; pick out what is decided.', 'Discuss the worry about money with someone calm.'],
  ['Child', 'Treat this as something new that needs gentleness.', 'A fresh start or a junior role can be a good place to learn.', 'Begin small with any new money plan.'],
  ['Fox', 'Stay observant and check that words match actions.', 'Protect your own interests and read the situation closely.', 'Be careful with offers that seem a little too neat.'],
  ['Bear', 'A strong presence shapes this; support should not become control.', 'A manager or powerful figure has a large say here.', 'Resources can be protected and grown with a firm hand.'],
  ['Stars', 'Shared hopes can guide the two of you through this.', 'Keep your long aim in view; it helps you choose.', 'A clear goal makes money decisions easier.'],
  ['Stork', 'A change for the better may already be under way.', 'A move or an improvement in your role is possible.', 'Your money arrangements may be ready for an upgrade.'],
  ['Dog', 'Loyalty and friendship are a sound foundation here.', 'A trusted colleague can be a real help.', 'Advice from someone loyal is worth hearing.'],
  ['Tower', 'Some distance or solitude is shaping the connection.', 'A large organisation or its rules set the terms.', 'A bank or institution may be where the answer lies.'],
  ['Garden', 'Meeting people and sharing a social life matter here.', 'Networking and being seen can open the way.', 'Social spending or community support is in the picture.'],
  ['Mountain', 'An obstacle is slowing closeness; find a way around it together.', 'A blockage or delay needs a patient, step-by-step approach.', 'Money is held up; plan for the wait.'],
  ['Crossroad', 'There is a choice to make about where this goes.', 'Two paths are open; compare them side by side.', 'Lay out the options before committing funds to one.'],
  ['Mice', 'Small neglects are wearing at trust; repair them early.', 'Time or morale is leaking away; find where.', 'Small losses are adding up; track where the money goes.'],
  ['Heart', 'Affection is at the centre; let it be seen.', 'Care about the work matters as much as the title.', 'Spend on what you truly love and trim what you do not.'],
  ['Ring', 'Commitment and its terms are the matter in hand.', 'A contract or ongoing partnership is in focus.', 'Recurring agreements and subscriptions are worth reviewing.'],
  ['Book', 'There is something not yet known; ask with patience.', 'Study, research or confidential information is involved.', 'Find out what you have not been told before you pay.'],
  ['Letter', 'A written message may say what is hard to say aloud.', 'An email or document carries the key information.', 'Check statements, bills and written terms carefully.'],
  ['Man', 'A man, perhaps you, is central to how this unfolds.', 'Consider what part a particular man plays in this work.', 'A man, possibly you, has a say in this money matter.'],
  ['Woman', 'A woman, perhaps you, is central to how this unfolds.', 'Consider what part a particular woman plays in this work.', 'A woman, possibly you, has a say in this money matter.'],
  ['Lily', 'Patience and maturity bring calm between you.', 'Experience and a steady manner serve you well.', 'Unhurried, seasoned judgement is the guide for money.'],
  ['Sun', 'Warmth and openness can bring real happiness here.', 'Success is within reach if you put your energy behind it.', 'The money picture can brighten with visible, confident action.'],
  ['Moon', 'Deep feeling and intuition are stirring; give them space.', 'Your reputation and recognition are part of this.', 'Notice how mood affects the way you spend.'],
  ['Key', 'One honest answer may unlock the situation.', 'A solution or a decisive opening is available.', 'Find the one fix that makes the rest of the money fall into place.'],
  ['Fish', 'Money or independence may be shaping the relationship.', 'Business, trade or freelance work is in focus.', 'The flow of money is the main matter; watch what comes and goes.'],
  ['Anchor', 'Stability is on offer; check it has not become being stuck.', 'A lasting position rewards staying power.', 'Favour secure, long-term arrangements over quick ones.'],
  ['Cross', 'A burden weighs on this; you need not carry it alone.', 'A demanding duty needs support and a limit.', 'A money strain is heavy; get practical help with the plan.'],
];

const LENORMAND_TOPICS = Object.fromEntries(TOPICS.map(([name, relationships, career, money]) => [name, { relationships, career, money }]));

module.exports = { LENORMAND_TOPICS };
