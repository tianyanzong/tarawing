// What each card says when the question is about love, work or money, upright
// then reversed, in Tarawing's own words. They describe something to notice or
// consider; they promise nothing and give no medical, legal or money advice.
'use strict';
const { MINOR_TOPICS } = require('./tarotMinorTopics');

const card = (relationships, career, money) => ({ relationships, career, money });

const TAROT_TOPICS = {
  'The Fool': card(
    ['There is room for a fresh, open-hearted start if you can leave old expectations at the door.',
      'A leap taken without looking may leave you or the other person exposed.'],
    ['A new direction is worth trying, even before you feel fully ready for it.',
      'Check what the new step actually asks of you before you commit to it.'],
    ['A new venture with money calls for curiosity and a small, safe first step.',
      'Impulse spending or an untested plan deserves a second look.']),
  'The Magician': card(
    ['Saying clearly what you want can change how this connection goes.',
      'Watch for charm that says more than it means, including your own.'],
    ['You already have the skills to begin; the task is to put them to use.',
      'Talent is being scattered or oversold; match the promise to the work.'],
    ['Resources you already hold can do more than you have asked of them.',
      'Read the details of any offer that sounds clever and effortless.']),
  'The High Priestess': card(
    ['Listen to what goes unsaid; your sense of the other person has something to tell you.',
      'You may be talking yourself out of something you already know about this bond.'],
    ['Wait and observe; not everything about this role is visible yet.',
      'Hidden agendas or withheld information make it worth asking direct questions.'],
    ['Hold off on a money decision until the missing facts come to light.',
      'Something about these figures has been skipped over or kept quiet.']),
  'The Empress': card(
    ['Warmth, care and time together are what help this relationship grow.',
      'Giving so much that your own needs vanish can strain the bond.'],
    ['Work you nurture patiently has a good chance to bear fruit.',
      'A creative block or too much looking after others is slowing your own work.'],
    ['Steady care can build comfort and leave a little to enjoy.',
      'Comfort buying may be filling a gap that money does not fill.']),
  'The Emperor': card(
    ['Clear commitments and dependability matter more here than grand gestures.',
      'Control or stubbornness, on either side, is crowding out closeness.'],
    ['Structure, a plan and taking charge are likely to serve you well.',
      'Rigid rules or a controlling manner above you may need careful handling.'],
    ['A firm budget and clear limits put you in command of this.',
      'Either nothing is being managed or the grip is too tight to adapt.']),
  'The Hierophant': card(
    ['Shared values and the promises you both respect are worth talking about.',
      'The usual script may not fit the two of you; it is fair to write your own.'],
    ['Learn the established way first, or ask someone who has done it before.',
      'A conventional path may be boxing you in; test a different approach.'],
    ['Proven, ordinary methods suit this better than a shortcut.',
      'Question a habit about money that you follow only because others do.']),
  'The Lovers': card(
    ['A real choice to meet each other honestly sits at the centre of this.',
      'Your values may be pulling apart; name the difference before it widens.'],
    ['Choose the work that fits what you care about, not only what flatters you.',
      'A partnership at work is out of step and needs an honest talk.'],
    ['A money choice made together needs both people to agree on what matters.',
      'What you are spending on may not match what you say you value.']),
  'The Chariot': card(
    ['Moving forward together takes a shared direction and some self-control.',
      'Pushing for your own way may be pulling the two of you off course.'],
    ['Focused effort can carry this forward if you hold the reins steady.',
      'Too many directions at once are stalling progress; pick one.'],
    ['Disciplined follow-through can get you to the figure you have in mind.',
      'Spending or earning plans have drifted; set the direction again.']),
  'Strength': card(
    ['Patience and gentle honesty can do more here than winning the argument.',
      'Self-doubt may be speaking for you; be as kind to yourself as to them.'],
    ['Quiet persistence and composure are your advantage at work.',
      'Low confidence is holding back ability that you do have.'],
    ['Calm, steady restraint helps you through a tight or tempting moment.',
      'Worry is making money choices for you; slow down before the next one.']),
  'The Hermit': card(
    ['Some time alone to know what you want can help this relationship.',
      'Withdrawing for too long may read as not caring; let someone in.'],
    ['Step back and study the situation before deciding where to go next.',
      'Working in isolation is costing you; ask for another view.'],
    ['Review your figures quietly and carefully before acting on them.',
      'Avoiding advice or avoiding the numbers is leaving you stuck.']),
  'Wheel of Fortune': card(
    ['Circumstances are shifting, and the relationship may need to turn with them.',
      'A familiar pattern keeps coming round; notice your own part in it.'],
    ['A change in the wider picture may open a door; be ready to use it.',
      'A setback outside your control calls for patience more than blame.'],
    ['Income and costs can swing, so leave yourself some margin.',
      'A run of bad timing makes this a moment to protect what you have.']),
  'Justice': card(
    ['Fairness and plain truth are what this relationship is asking for.',
      'Something feels one-sided; check whether each of you is being heard.'],
    ['Weigh the facts and keep agreements clear and in writing.',
      'Unfair treatment or a muddled decision at work deserves to be raised.'],
    ['Check the terms carefully and settle what is owed on both sides.',
      'An imbalance in who pays or who is paid needs looking at.']),
  'The Hanged Man': card(
    ['Seeing this from the other side may change what you think you need.',
      'Waiting for the other person to move first is keeping you both still.'],
    ['A pause can show you an angle that pushing harder would miss.',
      'Putting the decision off is no longer teaching you anything.'],
    ['Delaying a purchase or a commitment may be the wiser move for now.',
      'Money is tied up in something you are reluctant to let go of.']),
  'Death': card(
    ['An old way of relating is ending, which can make room for a truer one.',
      'Holding on to how things were is making the change harder.'],
    ['A chapter at work is closing; prepare for what you want to follow it.',
      'Staying in a role that has run its course is draining you.'],
    ['Let go of a spending habit or arrangement that no longer serves you.',
      'A necessary change to your finances keeps being put off.']),
  'Temperance': card(
    ['Give and take, a little at a time, helps the two of you find a rhythm.',
      'One side is giving far more than the other; rebalance before resentment sets in.'],
    ['Blend your skills with others and let the work develop at a steady pace.',
      'Overwork or haste is upsetting the balance of your days.'],
    ['Moderate, regular habits do more here than any dramatic move.',
      'Spending has run to extremes; bring it back to what you can sustain.']),
  'The Devil': card(
    ['Ask whether this is closeness or a pattern that is hard to walk away from.',
      'You are beginning to see the hold this pattern has and can loosen it.'],
    ['Pressure or status may be keeping you somewhere that costs too much.',
      'There is a way out of a draining arrangement once you name it.'],
    ['Look honestly at debt or habits that have more control than you do.',
      'You are in a position to start freeing yourself from a costly tie.']),
  'The Tower': card(
    ['A sudden truth may shake things; what is sound can be rebuilt on it.',
      'Avoiding the hard conversation only lets the cracks spread.'],
    ['Plans may be upended, so know what you would keep and what you would drop.',
      'Signs of trouble at work are worth acting on before they grow.'],
    ['An unexpected cost or change calls for a cushion and a cool head.',
      'A near miss with money is a chance to repair the weak spot.']),
  'The Star': card(
    ['Openness and quiet hope can help this connection heal or deepen.',
      'Disappointment may be hiding what is still good between you.'],
    ['After a hard stretch, work that matters to you is worth moving toward.',
      'Discouragement is dimming your aim; return to why you began.'],
    ['A patient plan can restore your footing a little at a time.',
      'Feeling hopeless about money may stop you seeing the small steps open to you.']),
  'The Moon': card(
    ['Feelings are hazy just now; check your fears against what was actually said.',
      'A misunderstanding is starting to clear; ask while the door is open.'],
    ['Not everything is as it looks; gather facts before you react.',
      'Confusion about a role or task is lifting; confirm the details.'],
    ['Avoid deciding on money while the picture is still unclear.',
      'A hidden worry about money is coming into view where you can deal with it.']),
  'The Sun': card(
    ['Honest warmth and shared enjoyment are within reach here.',
      'Something good is being overshadowed; make time for simple pleasure together.'],
    ['Your work has a chance to be seen; present it plainly and with confidence.',
      'Recognition may be slow; keep your own record of what has gone well.'],
    ['Things look clearer, which makes this a good moment to review where you stand.',
      'Optimism may be running ahead of the figures; check them once more.']),
  'Judgement': card(
    ['A frank look at the past can help you decide what this becomes.',
      'Old blame or self-criticism is standing in the way of a fair hearing.'],
    ['Consider whether this work still answers what you feel called to do.',
      'Doubt is delaying a decision you already have the facts for.'],
    ['Review how past choices turned out and decide what to change.',
      'Putting off the reckoning with your accounts only makes it heavier.']),
  'The World': card(
    ['A sense of completeness is possible; mark how far the two of you have come.',
      'Something is left unsaid or unfinished before you can both move on.'],
    ['A project or stage is nearly complete; finish it well and note what you learned.',
      'Loose ends are keeping this from being done; list them and close them.'],
    ['A goal is coming within sight; see the last steps through.',
      'The plan is short of its finish; work out what is still missing.']),
};
Object.assign(TAROT_TOPICS, MINOR_TOPICS);

module.exports = { TAROT_TOPICS };
