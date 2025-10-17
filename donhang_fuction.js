let rowCounter = 0;

function initialize_app() { 
    //Cập nhật ngày hiện tại 
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, '0');
    const day = String(today.getDate()).padStart(2, '0');
    document.getElementById("ngay").value = `${day}/${month}/${year}`;

    // Xoá hết mọi dòng
    document.getElementById("invoiceBody").innerHTML = "";
    document.getElementById("total").textContent = "0";
    document.getElementById("driverNote").value = "";
    document.getElementById("invoicenumber").value = "";
    document.getElementById("makh").value = "";
    document.getElementById("diachi").value = "";

    //Đưa về một cột hàng
    add_row()
}

//Section khách hàng

//Điền tên khách hàng
function customer_info() {
    const makhInput = document.getElementById("makh");
    const diachiInput = document.getElementById("diachi");
    const makhDatalist = document.getElementById("makh-datalist");
    const diachiDatalist = document.getElementById("diachi-datalist");
    const ngayInput = document.getElementById("ngay");
  
    // Populate datalists
    if (window.customer_list && Array.isArray(window.customer_list)) {
      window.customer_list.forEach(c => {
        const option1 = document.createElement("option");
        option1.value = c.MKH;
        option1.label = c.TenKH;
        makhDatalist.appendChild(option1);
  
        const option2 = document.createElement("option");
        option2.value = c.DiaChi;
        option2.label = c.TenKH;
        diachiDatalist.appendChild(option2);
      });
    }
  
    // Fill address while typing MKH
    makhInput.addEventListener("input", function () {
      const val = this.value.toLowerCase().trim();
      const match = window.customer_list.find(c => c.MKH.toLowerCase().trim() === val);
      if (match) diachiInput.value = match.DiaChi || "";
    });
  
    // Type address -> back-fill MKH
    diachiInput.addEventListener("input", function () {
      const val = this.value.toLowerCase().trim();
      const match = window.customer_list.find(c => c.DiaChi.toLowerCase().trim() === val);
      if (match) makhInput.value = match.MKH || "";
    });
}
  
//Section lên đơn

//Tạo mã đơn đàng
// Tạo mã đơn an toàn (atomic) từ server
async function generateInvoiceNumber() {
    const mkh = document.getElementById("makh").value.trim();
    const dateHuman = document.getElementById("ngay").value.trim(); // "dd/mm/yyyy"
    if (!mkh) { alert("Vui lòng nhập MKH trước khi tạo số hoá đơn."); return; }
    if (!dateHuman) { alert("Vui lòng chọn ngày."); return; }
  
    try {
      const url = `/api/invoice/next?mkh=${encodeURIComponent(mkh)}&date=${encodeURIComponent(dateHuman)}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Không thể lấy số hoá đơn.");
  
      const { invoiceNumber } = await res.json();
      document.getElementById("invoicenumber").value = invoiceNumber;
      return invoiceNumber;
    } catch (err) {
      console.error(err);
      alert("Lỗi khi tạo số hoá đơn.");
    }
}
  
// Preview Đơn
async function previewOrder() {

    // ❌ Removed: no client-side generation here
    // const invoiceNumber = generateInvoiceNumber();

    const mkh           = document.getElementById("makh").value.trim();
    const diachi        = document.getElementById("diachi").value.trim();
    const car           = document.getElementById("car-select").value.trim();
    const rows          = document.querySelectorAll("#invoiceBody tr");
  
    const cellInput = (row, idx) => row.cells[idx]?.querySelector("input")?.value.trim() || "";
    const cellText  = (row, idx) => row.cells[idx]?.textContent?.trim() || "";
  
    const hasAtLeastOneLine = Array.from(rows).some(row => {
      const qty   = cellInput(row, 3);
      const price = cellInput(row, 4);
      return qty && price;
    });
  
    if (!mkh || !diachi || !car || rows.length === 0 || !hasAtLeastOneLine) {
      alert('Vui lòng điền MKH, Địa chỉ, Chọn xe và ít nhất 1 hàng có SL & Đơn giá.');
      return;
    }
  
    document.getElementById("previewMakh").textContent          = mkh;
    document.getElementById("previewDiachi").textContent        = diachi;
    document.getElementById("previewNgay").textContent          = document.getElementById("ngay").value;
    // ❌ No showing invoice number in preview
    const pin = document.getElementById("previewInvoicenumber");
    if (pin) pin.textContent = "";
    document.getElementById("previewCar").textContent           = car;
  
    const items = Array.from(rows).map(row => {
      const maSP    = cellInput(row, 0);
      const tenHang = cellInput(row, 1);
      const dvt     = cellInput(row, 2);
      const soLuong = parseFloat(cellInput(row, 3).replace(/,/g, "")) || 0;
      const donGia  = parseFloat(cellInput(row, 4).replace(/,/g, "")) || 0;
      const thanhTienText = cellText(row, 5).replace(/,/g, "");
      const thanhTien = thanhTienText ? (parseFloat(thanhTienText) || 0) : (soLuong * donGia);
      return { maSP, tenHang, dvt, soLuong, donGia, thanhTien };
    }).filter(it => it.soLuong > 0 && it.donGia > 0);
  
    const previewTableBody = document.getElementById("previewTableBody");
    previewTableBody.innerHTML = "";
    items.forEach(it => {
      const tr = document.createElement("tr");
      [it.maSP, it.tenHang, it.dvt, it.soLuong, it.donGia, it.thanhTien].forEach(val => {
        const td = document.createElement("td");
        td.textContent = (typeof val === "number") ? val.toLocaleString("en-US") : val;
        tr.appendChild(td);
      });
      previewTableBody.appendChild(tr);
    });
  
    document.getElementById("previewTotal").textContent =
      document.getElementById("total").textContent;
  
    document.getElementById("previewModal").style.display = "block";
    document.getElementById("modalOverlay").style.display = "block";
    qr_generate();
  
    const order = {
      // ❌ No invoiceNumber here; server will create it on confirm
      date:         document.getElementById("ngay").value.trim(),
      customerCode: mkh,
      address:      diachi,
      car,
      items
    };
    window.lastPreviewOrder = order;
    return order;
}
  

// Đóng Preview
function closePreview() {
    document.getElementById("previewModal").style.display = "none";
    document.getElementById("modalOverlay").style.display = "none";
}

// Gửi đơn hàng tới backend / MongoDB
async function confirmPreview() {
    // lấy order từ preview, nhưng bỏ invoiceNumber để server tự tạo
    const order = { ...window.lastPreviewOrder };
    delete order.invoiceNumber;
  
    const btn = document.getElementById("confirmBtn");
    btn && (btn.disabled = true);
  
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(order),
      });
      if (!res.ok) {
        const text = await res.text();
        throw new Error(text || `HTTP ${res.status}`);
      }
  
      const created = await res.json();
  
      // Cập nhật số hoá đơn do server tạo (ẩn, chỉ để QR)
      document.getElementById("invoicenumber").value = created.invoiceNumber;
  
      // (optional) cập nhật trong modal nếu bạn đang hiển thị — giữ trống để không hiển thị
      const pin = document.getElementById("previewInvoicenumber");
      if (pin) pin.textContent = "";
  
      // regenerate QR vì cần đúng invoice
      qr_generate();
  
      alert("Đã lưu đơn thành công.");
  
      closePreview();
      initialize_app();
  
    } catch (err) {
      console.error("❌ Lỗi lưu đơn:", err);
      alert("Lưu đơn thất bại. Kiểm tra console để xem chi tiết.");
    } finally {
      btn && (btn.disabled = false);
    }
}

//Tạo mã QR
function qr_generate() {
    const bankId = "970415"; 
    const accountNo = "102874117979"; 
    const accountName = "Le Viet Hong";
  
    const totalText = document.getElementById("total").textContent.replace(/,/g, '');
    const amount = parseFloat(totalText) || 0;
  
    const invoice = document.getElementById("invoicenumber").value || "";
    const addInfo = encodeURIComponent(invoice);
  
    const qrUrl = `https://img.vietqr.io/image/${bankId}-${accountNo}-compact.png` +
                  `?amount=${amount}&accountName=${encodeURIComponent(accountName)}&addInfo=${addInfo}`;
  
    const qrImg = document.getElementById("qrImage");
    qrImg.src = qrUrl;
}
  

//Section điều chỉnh

//Lệnh tạo thêm dòng
function add_row() { 
    const table = document.getElementById("invoiceBody");
    const row = table.insertRow();

    for (let i = 0; i < 6; i++) { 
        const cell = row.insertCell();
        if (i == 0) { 
            const input = document.createElement("input");
            input.type = "text";
            input.placeholder = "Nhập tên hàng hoặc chọn...";

            //Tự động gợi ý sản phẩm
            const datalistId = `masp-${rowCounter}`;
            input.setAttribute("list", datalistId);
            
            const datalist = document.createElement("datalist");
            datalist.id = datalistId;
            
            if (window.product_list && Array.isArray(window.product_list)) {
                window.product_list.forEach(p => {
                    const option = document.createElement("option");
                    option.value = p.MaSP;
                    option.label = p.TenHang;
                    datalist.appendChild(option);
                });
            }
            
            input.addEventListener("input", function () {
                const val = this.value.toLowerCase().trim();
                const match = window.product_list.find(p => p.MaSP.toLowerCase().trim() === val);
                if (match) {
                    row.cells[1].querySelector("input").value = match.TenHang;
                    row.cells[2].querySelector("input").value = match.DVT || "";
                    row.cells[4].querySelector("input").value = match.DonGia?.toLocaleString("en-US") || "";
                    //updateSubtotal(input);
                }
            });
            cell.appendChild(input);
            cell.appendChild(datalist);

        }
        else if (i == 1) { 
            const input = document.createElement("input");
            input.type = "text";
            input.placeholder = "Nhập tên hàng hoặc chọn...";

            //Tự động gợi ý sản phẩm
            const datalistId = `tenhang-${rowCounter}`;
            input.setAttribute("list", datalistId);
            
            const datalist = document.createElement("datalist");
            datalist.id = datalistId;
            
            if (window.product_list && Array.isArray(window.product_list)) {
                window.product_list.forEach(p => {
                    const option = document.createElement("option");
                    option.value = p.TenHang;
                    option.label = p.MaSP;
                    datalist.appendChild(option);
                });
            }
            
            input.addEventListener("input", function () {
                const val = this.value.toLowerCase().trim();
                const match = window.product_list.find(p => p.TenHang.toLowerCase().trim() === val);
                if (match) {
                    row.cells[0].querySelector("input").value = match.MaSP;
                    row.cells[2].querySelector("input").value = match.DVT || "";
                    row.cells[4].querySelector("input").value = match.DonGia?.toLocaleString("en-US") || "";
                    updateSubtotal(input);
                }
            });
            cell.appendChild(input);    
            cell.appendChild(datalist);

        }
        else if (i == 2) { 
            const input = document.createElement("input");
            input.type = "text";
            cell.appendChild(input);
        }
        else if (i == 3 || i == 4) { 
            const input = document.createElement("input");
            input.type = "text";
            input.setAttribute("inputmode", "numeric");
            input.addEventListener("input", () => formatAndUpdate(input));
            cell.appendChild(input);
        }
        else if (i == 5) { 
            cell.textContent = "0";
        }
    }
    rowCounter++;
    updateTotal();
}

//Lệnh xoá dòng
function delete_row(button) {
    const table = document.getElementById("invoiceBody");
    if (table.rows.length <= 1) {
      alert("Phải có ít nhất 1 dòng!");
      return;
    }
    table.deleteRow(table.rows.length - 1); //Xoá dòng cuối cùng
}

function clearInvoice() {
    const confirmed = confirm("Các chị muốn xoá đơn hả? 🙂");
    if (confirmed) {
      initialize_app();
    }
}

//Section tiền tệ

//Tính tiền mỗi dòng
function updateSubtotal(input) {
    const row = input.closest("tr");
    const qty = parseFloat(row.cells[3].querySelector("input")?.value.replace(/,/g, '') || 0);
    const price = parseFloat(row.cells[4].querySelector("input")?.value.replace(/,/g, '') || 0);
    row.cells[5].textContent = (qty * price).toLocaleString("en-US");
    updateTotal();
}

//Tính tiền tổng
function updateTotal() {
    let total = 0;
    const rows = document.querySelectorAll("#invoiceBody tr");
    rows.forEach(row => {
        const val = row.cells[5].textContent.replace(/,/g, '');
        total += parseFloat(val) || 0;
    });
    document.getElementById("total").textContent = total.toLocaleString("en-US");
}

function one_row() { //Still need to add fuction to delete row
    const table = document.getElementById("invoiceBody");
    while (table.rows.length < 1) { 
        add_row();
    }
}

//Tạo dấu phảy cho con số có đơn vị nghìn 1,000
function formatAndUpdate(input) {
    const raw = input.value.replace(/,/g, '');
    const num = parseFloat(raw);
    if (!isNaN(num)) {
      input.value = num.toLocaleString("en-US");
    }
    updateSubtotal(input);
}
