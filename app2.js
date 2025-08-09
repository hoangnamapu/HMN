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

    // load thông tin khách hàng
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

    // tự điền mã khách hàng
    makhInput.addEventListener("input", function () {
        const val = this.value.toLowerCase().trim();
        const match = window.customer_list.find(c => c.MKH.toLowerCase().trim() === val);
        if (match) {
            diachiInput.value = match.DiaChi || "";
        }
    });

    // Tự điền địa chỉ
    diachiInput.addEventListener("input", function () {
        const val = this.value.toLowerCase().trim();
        const match = window.customer_list.find(c => c.DiaChi.toLowerCase().trim() === val);
        if (match) {
            makhInput.value = match.MKH || "";
        }
    });
}
        

//Section lên đơn

// Preview Đơn
function previewOrder() {
    // Lấy thông tin khách hàng
    document.getElementById("previewMakh").textContent = document.getElementById("makh").value;
    document.getElementById("previewDiachi").textContent = document.getElementById("diachi").value;
    document.getElementById("previewNgay").textContent = document.getElementById("ngay").value;
    document.getElementById("previewInvoicenumber").textContent = document.getElementById("invoicenumber").value;
    document.getElementById("previewCar").textContent = document.getElementById("car-select").value;

    // Clear body first
    const previewTableBody = document.getElementById("previewTableBody");
    previewTableBody.innerHTML = "";
  
    // Lấy dữ liệu đơn hàng
    const rows = document.querySelectorAll("#invoiceBody tr");
    rows.forEach(row => {
        const newRow = document.createElement("tr");
    for (let i = 0; i < 6; i++) {
        const cell = document.createElement("td");
        if (i < 5) {
            const input = row.cells[i].querySelector("input");
            cell.textContent = input ? input.value : "";
        } else {
            cell.textContent = row.cells[i].textContent;
        }
        newRow.appendChild(cell);
    }
        previewTableBody.appendChild(newRow);
    });
  
    // Tổng cộng
    document.getElementById("previewTotal").textContent = document.getElementById("total").textContent;

    // Hiện modal
    document.getElementById("previewModal").style.display = "block";
    document.getElementById("modalOverlay").style.display = "block";

    qr_generate();
}   
  
// Đóng Preview
function closePreview() {
    document.getElementById("previewModal").style.display = "none";
    document.getElementById("modalOverlay").style.display = "none";
}

//Tạo mã QR
function qr_generate() {
    const bankId = "970415"; 
    const accountNo = "102874117979"; 
    const accountName = "Le Viet Hong";
  
    const totalText = document.getElementById("total").textContent.replace(/,/g, '');
    const amount = parseFloat(totalText) || 0;
  
    const invoice = document.getElementById("invoicenumber").value || "";
    const addInfo = encodeURIComponent("Thanh toan don hang " + invoice);
  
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


