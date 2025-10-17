// server.js
require('dotenv').config();

const path = require('path');
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

/* ---------- Middleware ---------- */
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); 

/* ---------- MongoDB connect ---------- */
(async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 5000,
      dbName: 'DonHang',
    });
    console.log('✅ MongoDB connected');
    
    // Clean up database after connection
    await cleanupDatabase();
    
  } catch (err) {
    console.error('❌ MongoDB connection error:', err.message);
    process.exit(1);
  }
})();

/* ---------- Database cleanup and index management ---------- */
async function cleanupDatabase() {
  try {
    console.log('🔧 Checking database indexes...');
    
    // Check if InvoiceCounters collection exists
    const collections = await mongoose.connection.db.listCollections({ name: 'InvoiceCounters' }).toArray();
    
    if (collections.length > 0) {
      const counterCollection = mongoose.connection.db.collection('InvoiceCounters');
      
      // Get existing indexes
      const indexes = await counterCollection.indexes();
      console.log('Existing indexes:', indexes.map(idx => ({ name: idx.name, key: idx.key })));
      
      // Drop problematic indexes if they exist
      const problematicIndexes = indexes.filter(idx => 
        idx.key && (idx.key.mkh !== undefined || idx.key.dateHuman !== undefined)
      );
      
      for (const idx of problematicIndexes) {
        if (idx.name !== '_id_') { // Never drop the _id index
          console.log(`🗑️  Dropping problematic index: ${idx.name}`);
          try {
            await counterCollection.dropIndex(idx.name);
          } catch (err) {
            console.log(`   Index ${idx.name} might not exist anymore:`, err.message);
          }
        }
      }
      
      // Clean up any invalid documents that might have null values
      const invalidDocs = await counterCollection.find({
        $or: [
          { _id: null },
          { _id: { $exists: false } }
        ]
      }).toArray();
      
      if (invalidDocs.length > 0) {
        console.log(`🗑️  Found ${invalidDocs.length} invalid documents, cleaning up...`);
        await counterCollection.deleteMany({
          $or: [
            { _id: null },
            { _id: { $exists: false } }
          ]
        });
      }
      
      // Remove any orphaned fields (mkh, dateHuman) from existing documents
      const updateResult = await counterCollection.updateMany(
        {},
        { 
          $unset: { 
            mkh: "", 
            dateHuman: "",
            // Remove any other old fields that might exist
            customerCode: "",
            date: ""
          } 
        }
      );
      
      if (updateResult.modifiedCount > 0) {
        console.log(`🔧 Cleaned up ${updateResult.modifiedCount} documents`);
      }
    }
    
    console.log('✅ Database cleanup completed');
    
  } catch (error) {
    console.error('❌ Error during database cleanup:', error);
    // Don't exit the process, just log the error
  }
}

/* ---------- Schemas ---------- */
const ItemSchema = new mongoose.Schema(
  { name: { type: String, required: true, trim: true }, qty: { type: Number, default: 1, min: 0 } },
  { timestamps: true }
);
const Item = mongoose.model('Item', ItemSchema);

const OrderItemSchema = new mongoose.Schema(
  {
    maSP: String,
    tenHang: String,
    dvt: String,
    soLuong: { type: Number, default: 0 },
    donGia: { type: Number, default: 0 },
    thanhTien: { type: Number, default: 0 },
  },
  { _id: false }
);

const OrderSchema = new mongoose.Schema(
  {
    invoiceNumber: { type: String, required: true }, // will be auto-set if missing
    date: { type: String, required: true },          // dd/mm/yyyy
    customerCode: { type: String, required: true },
    address: { type: String, required: true },
    car: { type: String, required: true },
    items: { type: [OrderItemSchema], default: [] },
    total: { type: Number, default: 0 },
  },
  { timestamps: true }
);
OrderSchema.index({ invoiceNumber: 1 }, { unique: true });
// Add performance indexes
OrderSchema.index({ customerCode: 1, date: 1 });
OrderSchema.index({ date: 1 });

const Order = mongoose.model('Order', OrderSchema);

/* ---------- Improved Atomic invoice counter (shared per day) ---------- */
const CounterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true }, // dd/mm/yyyy (same as payload.date)
    seq: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'InvoiceCounters' }
);
const Counter = mongoose.model('InvoiceCounter', CounterSchema);

/* ---------- Helper Functions ---------- */
function validateDateFormat(dateStr) {
  // Validate dd/mm/yyyy format
  const regex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
  const match = dateStr.match(regex);
  if (!match) return false;
  
  const [, dd, mm, yyyy] = match;
  const day = parseInt(dd, 10);
  const month = parseInt(mm, 10);
  const year = parseInt(yyyy, 10);
  
  // Basic validation
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  if (year < 2000 || year > 3000) return false;
  
  return true;
}

function validateCustomerCode(code) {
  // Customer code validation: alphanumeric, 2-10 characters
  const regex = /^[A-Za-z0-9]{2,10}$/;
  return regex.test(code);
}

function toDateCodeYYYYMMDD(dateHuman) {
  if (!validateDateFormat(dateHuman)) {
    throw new Error(`Invalid date format: ${dateHuman}. Expected dd/mm/yyyy`);
  }
  
  const [dd, mm, yyyy] = dateHuman.split('/');
  return `${yyyy}${mm.padStart(2, '0')}${dd.padStart(2, '0')}`;
}

async function nextInvoiceNumber(mkh, dateHuman) {
  // Validate inputs
  if (!mkh || typeof mkh !== 'string') {
    throw new Error('Customer code (mkh) is required and must be a string');
  }
  if (!dateHuman || typeof dateHuman !== 'string') {
    throw new Error('Date is required and must be a string in dd/mm/yyyy format');
  }
  
  mkh = mkh.trim().toUpperCase(); // Normalize customer code
  dateHuman = dateHuman.trim();
  
  if (!validateDateFormat(dateHuman)) {
    throw new Error(`Invalid date format: ${dateHuman}. Expected dd/mm/yyyy`);
  }
  
  if (!validateCustomerCode(mkh)) {
    throw new Error(`Invalid customer code format: ${mkh}`);
  }

  try {
    // Use session for transaction to prevent race conditions
    const session = await mongoose.startSession();
    let result;
    
    await session.withTransaction(async () => {
      // Find and increment counter atomically
      const doc = await Counter.findOneAndUpdate(
        { _id: dateHuman },          // e.g. "10/08/2025"
        { $inc: { seq: 1 } },
        { 
          new: true, 
          upsert: true,
          session // Use transaction session
        }
      ).lean();

      const seq = String(doc.seq).padStart(3, '0'); // 001, 002, ...
      const dateCode = toDateCodeYYYYMMDD(dateHuman); // e.g. "20250810"
      result = `${mkh}-${dateCode}-${seq}`;
    });
    
    await session.endSession();
    return result;
    
  } catch (error) {
    console.error('Error generating invoice number:', error);
    throw new Error(`Failed to generate invoice number: ${error.message}`);
  }
}

/* ---------- Health & Items ---------- */
app.get('/api/health', (_, res) => res.json({ ok: true }));

app.get('/api/items', async (_, res) => {
  const items = await Item.find().lean();
  res.json(items);
});

app.post('/api/items', async (req, res) => {
  try {
    const doc = await Item.create(req.body);
    res.status(201).json(doc);
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

/* ---------- Orders routes (ORDER MATTERS) ---------- */

// Create order (server will generate invoiceNumber if missing)
app.post('/api/orders', async (req, res) => {
  try {
    const payload = req.body || {};
    
    // Validate required fields
    const requiredFields = ['customerCode', 'date', 'address', 'car'];
    const missingFields = requiredFields.filter(field => !payload[field]?.toString().trim());
    
    if (missingFields.length > 0) {
      return res.status(400).json({ 
        ok: false, 
        error: `Thiếu trường bắt buộc: ${missingFields.join(', ')}` 
      });
    }

    // Normalize and validate inputs
    const customerCode = payload.customerCode.toString().trim();
    const date = payload.date.toString().trim();
    
    if (!validateDateFormat(date)) {
      return res.status(400).json({ 
        ok: false, 
        error: 'Định dạng ngày không hợp lệ. Yêu cầu dd/mm/yyyy' 
      });
    }
    
    if (!validateCustomerCode(customerCode)) {
      return res.status(400).json({ 
        ok: false, 
        error: 'Mã khách hàng không hợp lệ' 
      });
    }

    // Handle invoice number
    let invoiceNumber = (payload.invoiceNumber || '').toString().trim();
    
    if (!invoiceNumber) {
      try {
        invoiceNumber = await nextInvoiceNumber(customerCode, date);
      } catch (error) {
        return res.status(500).json({ 
          ok: false, 
          error: `Không thể tạo số hóa đơn: ${error.message}` 
        });
      }
    } else {
      // If invoice number is provided, check if it already exists
      const existing = await Order.findOne({ invoiceNumber }).lean();
      if (existing) {
        return res.status(400).json({ 
          ok: false, 
          error: `Số hóa đơn đã tồn tại: ${invoiceNumber}` 
        });
      }
    }

    // Process items and calculate total
    const items = Array.isArray(payload.items) ? payload.items : [];
    const calculatedTotal = items.reduce((sum, item) => {
      return sum + (Number(item?.thanhTien) || 0);
    }, 0);
    
    const total = payload.total !== undefined ? Number(payload.total) : calculatedTotal;

    // Create the order
    const orderData = {
      ...payload,
      customerCode,
      date,
      invoiceNumber,
      items,
      total
    };

    const doc = await Order.create(orderData);
    
    console.log(`✅ Created order: ${invoiceNumber} for ${customerCode} on ${date}`);
    
    res.status(201).json({ 
      ok: true, 
      id: doc._id, 
      invoiceNumber: doc.invoiceNumber 
    });
    
  } catch (error) {
    console.error('Error creating order:', error);
    
    // Handle specific MongoDB errors
    if (error.code === 11000) {
      return res.status(400).json({ 
        ok: false, 
        error: 'Số hóa đơn đã tồn tại' 
      });
    }
    
    res.status(500).json({ 
      ok: false, 
      error: 'Lỗi server khi tạo đơn hàng' 
    });
  }
});

// ✅ Invoice preview helper used by frontend (dd/mm/yyyy input)
app.get('/api/invoice/next', async (req, res) => {
  try {
    const { mkh, date } = req.query;
    
    if (!mkh || !date) {
      return res.status(400).json({ 
        error: 'Thiếu tham số mkh hoặc date' 
      });
    }
    
    const customerCode = mkh.toString().trim();
    const dateStr = date.toString().trim();
    
    if (!validateDateFormat(dateStr)) {
      return res.status(400).json({ 
        error: 'Định dạng ngày không hợp lệ. Yêu cầu dd/mm/yyyy' 
      });
    }
    
    if (!validateCustomerCode(customerCode)) {
      return res.status(400).json({ 
        error: 'Mã khách hàng không hợp lệ' 
      });
    }
    
    const invoiceNumber = await nextInvoiceNumber(customerCode, dateStr);
    res.json({ invoiceNumber });
    
  } catch (error) {
    console.error('Error generating invoice preview:', error);
    res.status(500).json({ 
      error: `Lỗi tạo preview số hóa đơn: ${error.message}` 
    });
  }
});

// ✅ Count orders for MKH on a given day (supports both YYYYMMDD and dd/mm/yyyy input)
app.get('/api/orders/count', async (req, res) => {
  try {
    const { mkh, date } = req.query;
    
    if (!mkh || !date) {
      return res.status(400).json({ 
        error: 'Thiếu tham số mkh hoặc date' 
      });
    }
    
    // Handle both YYYYMMDD and dd/mm/yyyy formats
    let formattedDate;
    if (date.length === 8 && !date.includes('/')) {
      // YYYYMMDD format - convert to dd/mm/yyyy
      formattedDate = `${date.slice(6,8)}/${date.slice(4,6)}/${date.slice(0,4)}`;
    } else {
      // Assume dd/mm/yyyy format
      formattedDate = date;
    }
    
    if (!validateDateFormat(formattedDate)) {
      return res.status(400).json({ 
        error: 'Định dạng ngày không hợp lệ' 
      });
    }
    
    const count = await Order.countDocuments({ 
      customerCode: mkh.toString().trim().toUpperCase(), 
      date: formattedDate 
    });
    
    res.json({ count });
    
  } catch (error) {
    console.error('Error counting orders:', error);
    res.status(500).json({ 
      error: 'Lỗi server khi đếm đơn hàng' 
    });
  }
});

// List orders
app.get('/api/orders', async (_, res) => {
  try {
    const docs = await Order.find().sort({ createdAt: -1 }).limit(100).lean();
    res.json(docs);
  } catch (error) {
    console.error('Error listing orders:', error);
    res.status(500).json({ error: 'Lỗi server khi lấy danh sách đơn hàng' });
  }
});

// ONE :id route only (no regex in path); validate id inside
app.get('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ ok: false, error: 'Invalid id' });
    }
    const doc = await Order.findById(id).lean();
    if (!doc) return res.status(404).json({ ok: false, error: 'Not found' });
    res.json(doc);
  } catch (error) {
    console.error('Error fetching order:', error);
    res.status(500).json({ ok: false, error: 'Server error' });
  }
});

/* ---------- SPA fallback ---------- */
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(__dirname, 'home.html'));
});

/* ---------- Start ---------- */
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Server + Web running at http://localhost:${PORT}`);
});