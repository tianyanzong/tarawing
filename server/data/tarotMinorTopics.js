// What each minor-arcana card says when the question is about love, work or
// money: [upright, reversed], in step with the meanings in tarotDeck.js. They
// promise nothing and give no medical, legal or money advice.
'use strict';

const card = (relationships, career, money) => ({ relationships, career, money });

const MINOR_TOPICS = {
  // Wands
  'Ace of Wands': card(
    ['A spark of interest or a new energy between you is worth following.', 'The attraction is there, but something keeps it from catching.'],
    ['An idea has real energy behind it; give it a first concrete shape.', 'A project is struggling to start; find what is holding back the drive.'],
    ['A new way to earn or build may be opening; sketch it before spending on it.', 'An eager money plan has stalled; check what it still lacks.']),
  'Two of Wands': card(
    ['Talk about where you both want this to go beyond the next few weeks.', 'Fear of change may be keeping the two of you in a small, safe routine.'],
    ['Weigh the wider move while you still have a secure base to plan from.', 'A plan stays on paper; name what you are afraid to leave behind.'],
    ['Plan ahead for a larger goal before moving what is already secure.', 'Holding back for too long may mean a useful opening passes by.']),
  'Three of Wands': card(
    ['Looking ahead together can show how much this connection could grow.', 'Hopes for this relationship are taking longer than you expected.'],
    ['Early work is moving; widen your view and ask for help where it counts.', 'Delays are slowing results, so revisit the timeline and the support you have.'],
    ['Efforts already made may begin to pay back if you keep looking outward.', 'Expected income is late; plan for a longer wait.']),
  'Four of Wands': card(
    ['A shared milestone or a welcoming home is something to celebrate.', 'Tension close to home is muting a happy moment; speak of it gently.'],
    ['Mark what the team has reached before pressing on to the next aim.', 'Unease in your workplace is taking the shine off a result.'],
    ['A settled stretch allows a modest celebration within your means.', 'A planned occasion may need to be smaller or later than hoped.']),
  'Five of Wands': card(
    ['Friction is likely about two strong wills; decide what is worth arguing over.', 'Keeping the peace by saying nothing may only move the quarrel inward.'],
    ['Competition or clashing ideas need a clear rule for how to decide.', 'A dispute at work is cooling, or you are dodging one that needs airing.'],
    ['Several demands are pulling at the same money; rank them.', 'A money disagreement can begin to settle once the numbers are on the table.']),
  'Six of Wands': card(
    ['Pride in each other, spoken aloud, can lift this relationship.', 'Needing to be admired may be getting in the way of being close.'],
    ['Good work may be noticed now; accept the credit and pass some on.', 'Recognition is slow and doubt is creeping in; keep to your own standard.'],
    ['A success may improve your position; decide its use before it arrives.', 'Spending to look successful deserves a pause.']),
  'Seven of Wands': card(
    ['Stand by what matters to you without treating the other person as an opponent.', 'Constant defending has worn you down; say what you need instead.'],
    ['Your position is being tested; prepare your case and hold your ground.', 'You feel outnumbered at work; choose which point is still worth defending.'],
    ['Protect your budget against pressure from others to spend it.', 'Keeping up with demands on your money is becoming too much alone.']),
  'Eight of Wands': card(
    ['Messages and plans may move quickly, so say what you mean.', 'Crossed wires or a rushed reply can cause needless trouble between you.'],
    ['Things can move fast now; clear your desk so you can respond.', 'Momentum has stalled or messages have gone astray; follow them up.'],
    ['Money matters may move quickly; read before you agree.', 'A hurried transaction or a delayed payment is worth checking.']),
  'Nine of Wands': card(
    ['Past hurts may make you guarded; let the present person earn their own trust.', 'Weariness and defensiveness are keeping closeness out.'],
    ['You are nearer the finish than it feels; conserve your strength.', 'Old setbacks make it hard to go on; ask for relief where you can.'],
    ['Guard what you have built while you complete the last stretch.', 'Fatigue with money worries suggests simplifying before anything else.']),
  'Ten of Wands': card(
    ['One of you may be carrying too much of the relationship; divide the load.', 'A burden between you is finally being set down or divided.'],
    ['You are doing too much alone; hand something over or drop it.', 'The workload is past its limit, or relief is at last being arranged.'],
    ['Many obligations rest on the same income; list them and seek room.', 'A heavy money burden can be shared or reduced if you say it exists.']),
  'Page of Wands': card(
    ['A playful message or a new curiosity can freshen things.', 'Enthusiasm that comes and goes may leave the other person unsure.'],
    ['A new skill or a creative possibility is worth exploring.', 'Scattered interest makes it hard to get one thing under way.'],
    ['Learn about a new idea for earning before putting money behind it.', 'A passing excitement is a poor reason to spend.']),
  'Knight of Wands': card(
    ['Passion can move this quickly; check that you both want that pace.', 'Impulsive words or sudden distance are unsettling the bond.'],
    ['Bold action suits the moment if you have a plan for what follows.', 'A burst of effort is fading; decide what you can actually sustain.'],
    ['An adventurous money move needs a limit set in advance.', 'Acting on impulse with money may cost more than the thrill is worth.']),
  'Queen of Wands': card(
    ['Confidence and warmth make it easier to say what you want.', 'Jealousy or self-doubt may be colouring how you see them.'],
    ['Lead with assurance and bring others along with you.', 'Lost confidence is keeping you quieter at work than you need to be.'],
    ['Back your own judgement while keeping the figures in view.', 'Comparing yourself with others is pushing your spending.']),
  'King of Wands': card(
    ['Honest, generous initiative can set a good direction for you both.', 'Taking over every decision leaves little room for the other person.'],
    ['Think like a leader: set the aim and make the call.', 'A hasty or domineering style, yours or another, needs tempering.'],
    ['A clear strategy helps money follow your longer aim.', 'A large plan you do not yet fully believe in deserves more thought.']),
  // Cups
  'Ace of Cups': card(
    ['An open heart can bring new affection or renew what you have.', 'Feelings are being held back; you may need to refill before you can give.'],
    ['Work that moves you is worth making more room for.', 'You feel drained by your work; notice what used to restore you.'],
    ['A generous or welcome turn may ease how you feel about money.', 'Spending to fill an emotional gap is unlikely to fill it.']),
  'Two of Cups': card(
    ['A mutual bond between equals is possible here; meet halfway.', 'Something is out of balance between you and needs honest talk.'],
    ['A good working partnership can do more than either of you alone.', 'A collaboration is strained; restate what each person agreed to.'],
    ['A joint money arrangement works when both sides understand it alike.', 'An uneven money arrangement between two people needs revisiting.']),
  'Three of Cups': card(
    ['Time among friends can bring ease and joy to this connection.', 'Gossip or a third voice may be stirring trouble between you.'],
    ['Colleagues and allies can help; celebrate progress together.', 'Feeling left out of the group is worth raising or working around.'],
    ['Enjoy a shared treat while keeping it within reason.', 'Social spending is running ahead of what you meant to pay.']),
  'Four of Cups': card(
    ['Boredom may be hiding an offer of affection that is right in front of you.', 'Interest is returning; you may be ready to respond again.'],
    ['Restlessness with your work may mean an opening is going unnoticed.', 'You are ready to take up something new after a flat spell.'],
    ['Dissatisfaction with what you have may hide its real worth.', 'A chance you passed over is worth a second look.']),
  'Five of Cups': card(
    ['Grieving what went wrong is fair, but notice what is still standing.', 'You are starting to accept the loss and turn toward what remains.'],
    ['A disappointment stings; gather what you learned and what you kept.', 'Recovery from a work setback is beginning.'],
    ['A loss deserves a clear count of what is left to work with.', 'You are ready to rebuild after money you regret losing.']),
  'Six of Cups': card(
    ['A shared memory or an old kindness can soften things between you.', 'Comparing now with how it used to be may keep you from seeing it.'],
    ['Past experience or a former contact may be useful again.', 'An old way of working has had its day; move on from it.'],
    ['Help from family or an old connection may figure in your money.', 'Habits about money learned long ago are due for an update.']),
  'Seven of Cups': card(
    ['Separate the person in front of you from the one you imagine.', 'The daydream is clearing and you can see what you actually want.'],
    ['Many possibilities tempt; test which of them is real.', 'A firmer choice about your work is taking shape.'],
    ['Attractive options may not be what they seem; compare them soberly.', 'You can now narrow your money choices to what is workable.']),
  'Eight of Cups': card(
    ['Ask whether this still nourishes you, or whether you want something deeper.', 'You hesitate to leave, or feel drawn back; be honest about why.'],
    ['Leaving work that no longer satisfies may be worth planning.', 'Staying out of habit and staying by choice are different; decide which.'],
    ['Walking away from a poor arrangement may cost less than staying in it.', 'You keep returning to a money pattern you meant to leave.']),
  'Nine of Cups': card(
    ['Contentment is close; say what would make you happy together.', 'Wanting ever more from them may leave you unsatisfied by what is given.'],
    ['A result you hoped for is within reach; enjoy it when it comes.', 'An achievement feels flat; ask what you were really after.'],
    ['A comfortable stretch is a good time to set something aside.', 'Treats are not satisfying for long; watch how often you reach for one.']),
  'Ten of Cups': card(
    ['Lasting harmony is worth building through small daily care.', 'A picture of happiness may be covering strain that needs naming.'],
    ['A workplace or team where you belong is worth valuing.', 'Your values and those around you at work are out of step.'],
    ['Put money toward what makes home life secure and peaceful.', 'Family expectations about money are a source of strain.']),
  'Page of Cups': card(
    ['A tender message or a shy gesture may open the door.', 'Moodiness or wishful thinking can blur what is really on offer.'],
    ['An imaginative idea is worth hearing out, including your own.', 'A vague offer or a daydream about work needs concrete terms.'],
    ['A small, pleasant money surprise is possible; keep expectations modest.', 'Wishful thinking about money deserves a plain check.']),
  'Knight of Cups': card(
    ['A heartfelt invitation may be on its way, or it may be yours to make.', 'Charm without follow-through calls for watching what is done.'],
    ['Follow work that appeals to you, and ask how it would hold up daily.', 'An appealing offer may be mostly surface; look underneath.'],
    ['An appealing proposal about money still needs its details read.', 'Smooth talk about money is a reason to slow down.']),
  'Queen of Cups': card(
    ['Calm, attentive care can help the other person open up.', 'You may be absorbing their moods until your own needs disappear.'],
    ['Your sense of what people need is an asset at work.', 'Caring for everyone at work is leaving you with nothing in reserve.'],
    ['Be generous with a clear idea of what you can afford to give.', 'Sympathy is leading your wallet; set a kind limit.']),
  'King of Cups': card(
    ['Steady, mature feeling can carry you both through a tense spell.', 'Feelings held down or used as leverage may surface sooner than you think.'],
    ['Stay composed and fair; others may take their tone from you.', 'Unspoken frustration at work is shaping how you act.'],
    ['Make money decisions calmly, after the strong feeling has passed.', 'Avoid letting guilt or pressure from another steer the money.']),
  // Swords
  'Ace of Swords': card(
    ['One honest, clear conversation can cut through a lot of confusion.', 'Sharp words may wound; decide what needs saying and how.'],
    ['A clear idea or a breakthrough can set the work straight.', 'Muddled thinking or forceful tactics are hurting your case.'],
    ['Plain facts now make the money question much easier to answer.', 'Confused figures need untangling before any choice.']),
  'Two of Swords': card(
    ['Avoiding the question keeps you both suspended; look at it together.', 'The standoff is breaking, and something has to be decided.'],
    ['Two options look even; gather the fact that would tip them.', 'Information or a deadline is forcing a work choice.'],
    ['Do not let a money decision sit only because both options feel awkward.', 'A held-back payment or choice now needs an answer.']),
  'Three of Swords': card(
    ['A painful truth or distance is being felt; give the hurt some room.', 'Healing is slow but begun; speaking of the hurt may help it along.'],
    ['Criticism or a rejection stings; take what is useful from it.', 'An old disappointment at work is still affecting you.'],
    ['A money blow may feel personal; look at it as a problem to solve.', 'You are recovering from a painful cost; keep the repair steady.']),
  'Four of Swords': card(
    ['A little quiet and space may do more than another discussion.', 'Restlessness may push you to reopen things before you are ready.'],
    ['Rest before the next push; a tired mind decides badly.', 'You are nearing burnout; guard some time to recover.'],
    ['Pause spending and new commitments while you recover your bearings.', 'Money worry keeps you from resting; write the facts down and stop for today.']),
  'Five of Swords': card(
    ['Winning the argument may cost more closeness than it is worth.', 'Making amends is possible if someone moves first.'],
    ['A conflict may leave losers; decide which battles to skip.', 'Resentment from a past clash is still in the room.'],
    ['Watch for terms where one side gains at the cost of the other.', 'A money dispute may be ready to be patched up.']),
  'Six of Swords': card(
    ['Moving toward calmer water is possible if you both want to leave the fight.', 'Old troubles keep travelling with you; unpack them.'],
    ['A transfer or change of pace may take you away from trouble.', 'A move at work is delayed; prepare while you wait.'],
    ['Conditions can ease gradually with a deliberate change of approach.', 'Past money trouble is still being carried; plan how to set it down.']),
  'Seven of Swords': card(
    ['Something is being kept back; ask openly before drawing conclusions.', 'This is a good moment to come clean or to hear someone out.'],
    ['Work carefully and check who knows what before acting alone.', 'A shortcut or hidden plan may surface; take advice.'],
    ['Read the small print and do not rely on assurances alone.', 'A concealed cost can now be found and dealt with.']),
  'Eight of Swords': card(
    ['You may have more choice here than your fears allow.', 'You are beginning to see options and speak more freely.'],
    ['A sense of being stuck deserves testing against the actual rules.', 'Restrictions are loosening; look again at what you ruled out.'],
    ['List the real limits; some money barriers may be assumed ones.', 'A way out of a tight position is becoming visible.']),
  'Nine of Swords': card(
    ['Worry is magnifying this; bring it into daylight by talking.', 'A private fear is easing, or is ready to be shared.'],
    ['Anxiety about work grows at night; write down what is actually known.', 'The dread is lifting, or it is time to tell someone about it.'],
    ['Face the figure you fear; it is easier to plan for than a shadow.', 'Money worry can shrink once someone else knows about it.']),
  'Ten of Swords': card(
    ['Something has reached its low point; honesty about that lets recovery begin.', 'You are slowly getting up again, or resisting an ending already here.'],
    ['A hard ending at work marks where rebuilding starts.', 'Recovery is under way; do not reopen what is finished.'],
    ['If money has hit bottom, seek help and plan the first step up.', 'The worst may be behind you; rebuild in small, steady moves.']),
  'Page of Swords': card(
    ['Curiosity and direct questions can help you understand each other.', 'Hasty words or second-hand talk may cause trouble.'],
    ['Gather information before offering your conclusion.', 'Being caught unprepared is the risk; check your facts.'],
    ['Research the terms yourself before relying on a summary from others.', 'A rumour or a half-read notice is no basis for a money move.']),
  'Knight of Swords': card(
    ['Directness is useful if you leave the other person time to answer.', 'A reckless argument can do damage that is slow to mend.'],
    ['Act decisively once you know where you are heading.', 'Rushing in several directions is scattering your effort.'],
    ['Speed is not your friend if the terms are unread.', 'A rash money decision may need undoing; wait a day first.']),
  'Queen of Swords': card(
    ['Clear boundaries and honest speech can protect what is good.', 'Old hurt may be turning into coldness or harsh judgement.'],
    ['Independent judgement is your strength; state your view plainly.', 'Criticism, given or received, is cutting deeper than it needs to.'],
    ['Look at the numbers without sentiment and decide what stays.', 'Bitterness about a past cost may be steering a present choice.']),
  'King of Swords': card(
    ['Fairness and calm reasoning can help you settle a difficult point.', 'Using logic to win rather than understand keeps you apart.'],
    ['Bring expertise and a firm, fair decision to the task.', 'Watch for authority used harshly, whether yours or above you.'],
    ['Decide by clear principles and get qualified advice where it matters.', 'Be wary of clever arguments that pressure you about money.']),
  // Pentacles
  'Ace of Pentacles': card(
    ['A solid, practical gesture may begin something lasting.', 'Practical matters are delaying a fresh start between you.'],
    ['A real opening may appear; check its footing and take the first step.', 'A chance at work is delayed or slipping; see what it needs.'],
    ['A new source of security may be available; start it carefully.', 'Do not count on an opportunity until its basics are confirmed.']),
  'Two of Pentacles': card(
    ['Making time for each other among other duties takes some juggling.', 'The relationship is getting whatever is left over; rearrange something.'],
    ['Flexibility helps while priorities keep changing.', 'You are overstretched; choose what to set down first.'],
    ['Keep money moving in order and watch the timing of bills.', 'Too many payments are in the air; simplify before one drops.']),
  'Three of Pentacles': card(
    ['Working on something together can bring you closer.', 'You are not pulling the same way; agree who does what.'],
    ['Skilled teamwork can earn you notice; ask for feedback.', 'Poor coordination means good effort is not landing.'],
    ['Advice from someone who knows the craft is worth its price.', 'Careless work or unclear roles may be costing money.']),
  'Four of Pentacles': card(
    ['Holding too tightly may crowd out trust and ease.', 'You are learning to loosen your grip, or fear of loss is in charge.'],
    ['Protecting your position is sensible, but not at the price of all growth.', 'Letting go of control may free the work to move.'],
    ['Saving and guarding what you have is well supported just now.', 'Fear of running short is driving choices; check it against the figures.']),
  'Five of Pentacles': card(
    ['Feeling shut out is painful; say so rather than assume they know.', 'Warmth is returning as help or an apology is accepted.'],
    ['A lean spell may feel lonely; look for the support that does exist.', 'Prospects are recovering as you let others help.'],
    ['Hardship calls for asking about every source of help open to you.', 'A tight period is beginning to ease; keep the plan going.']),
  'Six of Pentacles': card(
    ['Notice whether giving and receiving are flowing both ways.', 'Favours with conditions attached are weighing on the bond.'],
    ['Mentoring, given or received, can move things on.', 'Unequal treatment or unreturned effort is worth addressing.'],
    ['Fair help may be available, to you or from you.', 'Check the strings on a loan or gift and what is still owed.']),
  'Seven of Pentacles': card(
    ['Look honestly at how this has grown and what it still needs.', 'Impatience, or effort that is not returned, is wearing on you.'],
    ['Pause and assess whether this slow progress is heading where you want.', 'Much effort is bringing little back; change the method or the aim.'],
    ['Review how patient saving is doing before adding more to it.', 'Money keeps going into something with little to show; reconsider it.']),
  'Eight of Pentacles': card(
    ['Attention to small things is how this relationship gets better.', 'Going through the motions, or wanting it perfect, is dulling things.'],
    ['Practise and refine; skill built now is likely to be useful later.', 'Boredom or perfectionism is stalling the work.'],
    ['Steady effort and careful records improve your position.', 'Shortcuts with money tasks may create more work later.']),
  'Nine of Pentacles': card(
    ['A full life of your own makes you a better partner.', 'Comfort or independence may be keeping a distance between you.'],
    ['Enjoy the independence your skill has earned.', 'Your security may rest more on others than you would like.'],
    ['Your own effort can provide comfort; take time to enjoy some of it.', 'Appearances of ease may be costing more than they give.']),
  'Ten of Pentacles': card(
    ['Think about what you are building for the long run, family included.', 'Family pressures or shaky foundations need attention.'],
    ['Look for work that offers lasting footing, not only a quick win.', 'An established place may be less stable than it looks.'],
    ['Plan for the long term and for those who depend on you.', 'Inheritance or family money matters are best discussed openly.']),
  'Page of Pentacles': card(
    ['Small, dependable acts can show you are serious.', 'Good intentions without follow-through may disappoint.'],
    ['A course or a practical offer is worth studying closely.', 'Lost focus or putting things off is slowing your learning.'],
    ['Learn the basics and begin a modest, regular habit.', 'A money plan with no next step is only a wish.']),
  'Knight of Pentacles': card(
    ['Reliability may count for more here than excitement.', 'Routine has turned to inertia; try something together.'],
    ['Steady, thorough work finishes what flashier effort leaves.', 'Caution has become stagnation; take one measured step.'],
    ['Slow, regular care of your money suits this moment.', 'Doing nothing is also a money choice; review it.']),
  'Queen of Pentacles': card(
    ['Practical kindness and a comfortable space help love settle.', 'Looking after everything but yourself is straining you both.'],
    ['Resourceful, grounded handling of people and tasks serves you.', 'Home and work duties are squeezing each other; adjust one.'],
    ['Manage what you have with care and allow for some generosity.', 'Worry about money is crowding out care for yourself.']),
  'King of Pentacles': card(
    ['Steadiness and provision matter, alongside time and attention.', 'Measuring love by money or holding a stubborn line is a risk.'],
    ['Patient, responsible management can build lasting standing.', 'Status or profit may be taking priority over what the work needs.'],
    ['Long-practised discipline with money is your best guide.', 'Greed or stubbornness could turn a sound position sour.']),
};

module.exports = { MINOR_TOPICS };
