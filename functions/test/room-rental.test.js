const test = require("node:test");
const assert = require("node:assert/strict");
const { DEFAULT_ROOM_RENTAL_PLANS, roomRentalExpiry, calculateRoomRentalBalance, validateRoomRentalPlans } = require("../lib/room-rental");

test("room rental expiry returns an exact safe millisecond timestamp", () => {
  const now = 1_800_000_000_000;
  assert.equal(roomRentalExpiry(now, 30), now + 30 * 24 * 60 * 60 * 1000);
});

test("room rental expiry rejects timestamps that overflow the safe integer range", () => {
  assert.throws(
    () => roomRentalExpiry(Number.MAX_SAFE_INTEGER - 1, 1),
    { message: "INVALID_ROOM_RENTAL_EXPIRY" },
  );
});

test("room rental balance rejects malformed or insufficient coin balances", () => {
  assert.equal(calculateRoomRentalBalance(5000, 1000), 4000);
  assert.equal(calculateRoomRentalBalance(999, 1000), null);
  assert.equal(calculateRoomRentalBalance(Number.MAX_SAFE_INTEGER + 1, 1), null);
});

test("room rental plan validation rejects duplicate identifiers and unsafe prices", () => {
  const plan = { planId: "room_30d", name: "Room rental", durationDays: 30, priceCoins: 1000, active: true };
  assert.equal(validateRoomRentalPlans([plan]).length, 1);
  assert.throws(() => validateRoomRentalPlans([plan, plan]), { message: "INVALID_ROOM_RENTAL_PLAN_ID" });
  assert.throws(() => validateRoomRentalPlans([{ ...plan, priceCoins: Number.MAX_SAFE_INTEGER + 1 }]), {
    message: "INVALID_ROOM_RENTAL_PLAN_FIELDS",
  });
});

test("no rental price or duration is offered before Super Owner configures a plan", () => {
  assert.deepEqual(DEFAULT_ROOM_RENTAL_PLANS, []);
  assert.deepEqual(validateRoomRentalPlans(DEFAULT_ROOM_RENTAL_PLANS), []);
});

test("owner-configured room rental prices and durations accept safe custom terms", () => {
  const custom = [
    { planId: "room_trial_2d", name: "تجربة يومين", durationDays: 2, priceCoins: 125, active: true },
    { planId: "room_long_10y", name: "خطة طويلة", durationDays: 3650, priceCoins: 250000, active: false },
  ];
  assert.deepEqual(validateRoomRentalPlans(custom), custom);
  assert.throws(() => validateRoomRentalPlans([
    { ...custom[0], durationDays: 3651 },
  ]), { message: "INVALID_ROOM_RENTAL_PLAN_FIELDS" });
  assert.throws(() => validateRoomRentalPlans([
    { ...custom[0], priceCoins: 0 },
  ]), { message: "INVALID_ROOM_RENTAL_PLAN_FIELDS" });
});


test("rented-room capacities are restricted to the seven approved tiers", () => {
  const { ROOM_RENTAL_CAPACITIES, isSupportedRoomRentalCapacity } = require("../lib/room-rental");
  assert.deepEqual(ROOM_RENTAL_CAPACITIES, [5, 10, 25, 50, 100, 500, 1000]);
  for (const capacity of ROOM_RENTAL_CAPACITIES) assert.equal(isSupportedRoomRentalCapacity(capacity), true);
  for (const capacity of [0, 6, 24, 49, 99, 101, 499, 501, 999, 1001, "50", null]) {
    assert.equal(isSupportedRoomRentalCapacity(capacity), false);
  }
});

const { ROOM_RENTAL_CURRENCY, readRoomRentalCatalog, nextRoomRentalCatalogVersion,
  validateRoomRentalQuoteIntent, selectRoomRentalQuote, readRoomRentalQuote,
  matchesRoomRentalQuoteIntent, matchesRoomRentalQuoteSnapshot } = require("../lib/room-rental");
const offer = {planId:"room_30d",name:"30 days",durationDays:30,priceCoins:1000,active:true};
const requestQuote = {planId:offer.planId,expectedPriceCoins:offer.priceCoins,expectedDurationDays:offer.durationDays,
  expectedCatalogVersion:4,expectedCurrency:"BetaCoins",capacity:50};

test("rental catalog returns exact version with terms from one snapshot and never guesses a missing persisted version",()=>{
  assert.deepEqual(readRoomRentalCatalog(false,undefined),{plans:[],version:0,currency:ROOM_RENTAL_CURRENCY});
  assert.deepEqual(readRoomRentalCatalog(true,{plans:[offer],version:4}),{plans:[offer],version:4,currency:"BetaCoins"});
  for(const version of [undefined,null,0,-1,"4",1.5,Number.MAX_SAFE_INTEGER+1]){
    assert.throws(()=>readRoomRentalCatalog(true,{plans:[offer],version}),/INVALID_ROOM_RENTAL_CATALOG_VERSION/);
    assert.throws(()=>nextRoomRentalCatalogVersion(true,{version}),/INVALID_ROOM_RENTAL_CATALOG_VERSION/);
  }
  assert.equal(nextRoomRentalCatalogVersion(false,undefined),1);
  assert.equal(nextRoomRentalCatalogVersion(true,{version:4}),5);
  assert.throws(()=>nextRoomRentalCatalogVersion(true,{version:Number.MAX_SAFE_INTEGER}),/ROOM_RENTAL_CATALOG_VERSION_OVERFLOW/);
});

test("quote requires explicit exact supported duration, currency, version, price and capacity; no missing legacy field",()=>{
  const intent=validateRoomRentalQuoteIntent(requestQuote);
  assert.deepEqual(intent,{planId:"room_30d",priceCoins:1000,durationDays:30,catalogVersion:4,currency:"BetaCoins",capacity:50});
  for(const key of Object.keys(requestQuote)) assert.throws(()=>validateRoomRentalQuoteIntent({...requestQuote,[key]:undefined}),/INVALID_ROOM_RENTAL_QUOTE/);
  for(const override of [{expectedCatalogVersion:0},{expectedCatalogVersion:"4"},{expectedDurationDays:3651},{expectedDurationDays:2.5},{expectedCurrency:"USD"},{expectedPriceCoins:0},{capacity:51},{planId:"../unsafe"}]){
    assert.throws(()=>validateRoomRentalQuoteIntent({...requestQuote,...override}),/INVALID_ROOM_RENTAL_QUOTE/);
  }
});

test("same price is insufficient when version or duration changes; inactive or changed plans reject before debit",()=>{
  const intent=validateRoomRentalQuoteIntent(requestQuote);
  const catalog=readRoomRentalCatalog(true,{plans:[offer],version:4});
  const quote=selectRoomRentalQuote(catalog,intent);
  assert.deepEqual(quote,{...intent,planName:"30 days"});
  for(const settings of [
    {plans:[offer],version:5},
    {plans:[{...offer,durationDays:60}],version:4},
    {plans:[{...offer,priceCoins:1001}],version:4},
    {plans:[{...offer,active:false}],version:4},
    {plans:[{...offer,planId:"another_plan"}],version:4},
  ]) assert.equal(selectRoomRentalQuote(readRoomRentalCatalog(true,settings),intent),null);
  assert.equal(selectRoomRentalQuote(readRoomRentalCatalog(false,undefined),intent),null);
});

test("replay requires exact immutable original quote, including terms, name and capacity; legacy snapshot stays invalid",()=>{
  const intent=validateRoomRentalQuoteIntent(requestQuote);
  const quote=selectRoomRentalQuote(readRoomRentalCatalog(true,{plans:[offer],version:4}),intent);
  assert.deepEqual(readRoomRentalQuote(quote),quote);
  assert.equal(matchesRoomRentalQuoteIntent(quote,intent),true);
  assert.equal(matchesRoomRentalQuoteSnapshot({...quote},quote),true);
  for(const key of Object.keys(quote)) assert.equal(readRoomRentalQuote(Object.fromEntries(Object.entries(quote).filter(([k])=>k!==key))),null);
  assert.equal(readRoomRentalQuote({...quote,unexpected:true}),null);
  assert.equal(readRoomRentalQuote(null),null);
  assert.equal(readRoomRentalQuote({planId:"room_30d",priceCoins:1000,durationDays:30}),null);
  for(const change of [{planId:"room_90d"},{priceCoins:2000},{durationDays:90},{catalogVersion:5},{currency:"Other"},{capacity:100},{planName:"Changed"}]){
    assert.equal(matchesRoomRentalQuoteSnapshot({...quote,...change},quote),false);
  }
  assert.equal(matchesRoomRentalQuoteIntent(quote,{...intent,catalogVersion:5}),false);
});
