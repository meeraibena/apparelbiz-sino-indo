const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'frontend')));

const db = {
  registeredAccounts: [
    {
      email: 'factory@lingnan-apparel.cn',
      password: 'demo1234',
      role: 'manufacturer',
      company: 'Guangzhou Lingnan Modest Apparel Co., Ltd.',
      city: 'Panyu, Guangzhou, China',
      focus: 'Modest Wear & Abayas',
      tradeId: 'CN-MFG-101',
      partnerId: 'lingnan'
    },
    {
      email: 'buyer@surya-wholesale.id',
      password: 'demo1234',
      role: 'importer',
      company: 'PT Surya Modest & Tanah Abang Buyers',
      city: 'Tanah Abang, Jakarta',
      focus: 'Modest Wear & Abayas',
      tradeId: 'ID-IMP-201',
      partnerId: 'surya-wholesalers'
    }
  ],
  customListings: [],
  editedBuiltInProducts: {},
  deletedBuiltInProductIds: [],
  conversations: {},
  followsByPartner: {},
  inquiriesByPartner: {},
  frameworkEvaluations: [],
  restockAlerts: [],
  escrowOrders: []
};

function getConversationKey(a, b) {
  return [String(a || ''), String(b || '')].sort().join('__AND__');
}

app.get('/api/state', (_req, res) => {
  res.json({
    registeredAccounts: db.registeredAccounts.map(({ password, ...safe }) => safe),
    customListings: db.customListings,
    editedBuiltInProducts: db.editedBuiltInProducts,
    deletedBuiltInProductIds: db.deletedBuiltInProductIds,
    conversations: db.conversations,
    followsByPartner: db.followsByPartner,
    inquiriesByPartner: db.inquiriesByPartner
  });
});

app.post('/api/auth/register', (req, res) => {
  const { role, company, city, focus, email, password } = req.body || {};
  if (!role || !company || !city || !email || !password || password.length < 6) {
    return res.status(400).json({ error: 'All fields are required (password minimum 6 characters).' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  if (db.registeredAccounts.some(a => a.email === normalizedEmail)) {
    return res.status(409).json({ error: 'An account with this email already exists.' });
  }
  const account = {
    email: normalizedEmail,
    password,
    role,
    company: company.trim(),
    city: city.trim(),
    focus: focus || 'Modest Wear & Abayas',
    tradeId: `${role === 'manufacturer' ? 'CN-MFG' : 'ID-IMP'}-${Math.floor(300 + Math.random() * 699)}`,
    partnerId: `member-${Date.now()}`
  };
  db.registeredAccounts.push(account);
  const { password: _pw, ...safeAccount } = account;
  res.status(201).json({ account: safeAccount });
});

app.post('/api/auth/signin', (req, res) => {
  const { email, password } = req.body || {};
  const normalizedEmail = (email || '').trim().toLowerCase();
  const found = db.registeredAccounts.find(a => a.email === normalizedEmail && a.password === password);
  if (!found) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }
  const { password: _pw, ...safeAccount } = found;
  res.json({ account: safeAccount });
});

app.put('/api/profile', (req, res) => {
  const { email, company, city, focus } = req.body || {};
  const found = db.registeredAccounts.find(a => a.email === (email || '').trim().toLowerCase());
  if (!found) return res.status(404).json({ error: 'Account not found.' });
  if (company) found.company = company.trim();
  if (city) found.city = city.trim();
  if (focus !== undefined) found.focus = focus.trim();
  const { password: _pw, ...safeAccount } = found;
  res.json({ account: safeAccount });
});

app.post('/api/listings', (req, res) => {
  const body = req.body || {};
  const prod = body.product || {};
  const text = `${prod.name || ''} ${body.category || ''} ${prod.fabric || ''} ${prod.climateNote || ''}`.toLowerCase();
  const haramTerms = ['pork','porcine','pigskin','hog','lard','bacon','ham','alcohol','ethanol','wine','beer','liquor','blood','carrion'];
  const reasons = haramTerms.filter(t => new RegExp(`\\b${t}\\b`, 'i').test(text)).map(t => `Contains ${t}`);
  if (reasons.length > 0) {
    body.halalStatus = 'non_halal';
    body.halalReasons = reasons;
  } else if (!body.halalStatus) {
    body.halalStatus = 'halal';
    body.halalReasons = [];
  }
  const listing = req.body;
  if (!listing || !listing.product) return res.status(400).json({ error: 'Invalid listing payload.' });
  db.customListings.unshift(listing);
  res.status(201).json({ listing });
});

app.delete('/api/listings/:id', (req, res) => {
  const { id } = req.params;
  db.customListings = db.customListings.filter(item => item.id !== id);
  res.json({ deleted: id });
});

app.post('/api/follows/toggle', (req, res) => {
  const { actorPartnerId, targetPartnerId } = req.body || {};
  if (!actorPartnerId || !targetPartnerId) return res.status(400).json({ error: 'Missing partner IDs.' });
  const list = db.followsByPartner[actorPartnerId] || [];
  const idx = list.indexOf(targetPartnerId);
  if (idx >= 0) list.splice(idx, 1);
  else list.push(targetPartnerId);
  db.followsByPartner[actorPartnerId] = list;
  res.json({ follows: list });
});

app.post('/api/inquiries', (req, res) => {
  const { actorPartnerId, record } = req.body || {};
  if (!actorPartnerId || !record) return res.status(400).json({ error: 'Missing inquiry payload.' });
  const list = db.inquiriesByPartner[actorPartnerId] || [];
  list.unshift(record);
  db.inquiriesByPartner[actorPartnerId] = list;
  res.status(201).json({ record });
});

app.post('/api/messages', (req, res) => {
  const { senderPartnerId, targetPartnerId, senderEmail, sender, text } = req.body || {};
  if (!senderPartnerId || !targetPartnerId || !text) {
    return res.status(400).json({ error: 'Missing message fields.' });
  }
  const key = getConversationKey(senderPartnerId, targetPartnerId);
  const list = db.conversations[key] || [];
  const msg = {
    senderPartnerId,
    senderEmail,
    sender,
    text,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  };
  list.push(msg);
  db.conversations[key] = list;
  res.status(201).json({ message: msg });
});


// --- Integrated Framework Endpoints ---
app.get('/api/framework/catalog', (_req, res) => {
  res.json({
    consumerRules: {
      modestyProfiles: ['standard-modest', 'syari-loose', 'khimar-set'],
      excludedMaterials: ['pigskin', 'alcohol-dye', 'non-halal-gelatin-trim'],
      recyclingTiers: ['biodegradable', 'recycled-poly', 'upcycle-ready']
    },
    supplierRules: {
      paymentModes: ['ssl-escrow', 'lc-at-sight', 'milestone-release'],
      channels: ['instagram-shop', 'tiktok-shop', 'shopee-mall'],
      customsLanes: ['cn-id-air-express', 'cn-id-sea-lcl', 'cn-id-bonded-3pl']
    },
    factoryRules: {
      moqTiers: ['50-100', '~200', '>=300'],
      sampleLeadDays: [1, 15],
      bulkLeadDays: [15, 60],
      aqlStandard: 'AQL 2.5'
    }
  });
});

app.post('/api/framework/evaluate', (req, res) => {
  const payload = req.body || {};
  if (!payload.partnerId) return res.status(400).json({ error: 'partnerId is required.' });
  const record = { id: `eval-${Date.now()}`, createdAt: new Date().toISOString(), ...payload };
  db.frameworkEvaluations.unshift(record);
  res.status(201).json({ record });
});

app.post('/api/framework/restock-alerts', (req, res) => {
  const { partnerId, sku, thresholdUnits, channel } = req.body || {};
  if (!partnerId || !sku) return res.status(400).json({ error: 'partnerId and sku are required.' });
  const alert = {
    id: `alert-${Date.now()}`,
    partnerId,
    sku,
    thresholdUnits: Number(thresholdUnits) || 100,
    channel: channel || 'dashboard',
    createdAt: new Date().toISOString()
  };
  db.restockAlerts.unshift(alert);
  res.status(201).json({ alert });
});

app.post('/api/framework/escrow', (req, res) => {
  const { partnerId, orderRef, amountUsd, incoterm, lane } = req.body || {};
  if (!partnerId || !amountUsd) return res.status(400).json({ error: 'partnerId and amountUsd are required.' });
  const order = {
    id: `esc-${Date.now()}`,
    partnerId,
    orderRef: orderRef || `RFQ-${Date.now()}`,
    amountUsd: Number(amountUsd),
    incoterm: incoterm || 'FOB',
    lane: lane || 'cn-id-sea-lcl',
    status: 'SSL_ESCROW_HELD',
    createdAt: new Date().toISOString()
  };
  db.escrowOrders.unshift(order);
  res.status(201).json({ order });
});

app.listen(PORT, () => {
  console.log(`ApparelBiz server running at http://localhost:${PORT}`);
});
