# Dữ liệu demo phân công hội đồng

Đã bổ sung vào database local ngày 16/12/2026: 40 hồ sơ cho sinh viên có sẵn, 40 đề tài `[Demo]`, 3 hội đồng `[Demo]`, 471 báo cáo tuần, 60 điểm tiêu chí, 502 metadata tệp đính kèm, 346 lịch sử trạng thái, 126 thông báo, 1.344 audit sự kiện, 1 đơn phúc khảo và 3 đơn điều chỉnh. Tổng sau bổ sung: 100 sinh viên, 51 hồ sơ đồ án, 6 hội đồng.

| MSSV | Số lượng | Tình huống |
|---|---:|---|
| 6551071041–6551071052 | 12 | Đủ điều kiện bảo vệ, chưa có hội đồng |
| 6551071053–6551071056 | 4 | Đủ điều kiện nhưng GVHD trùng Chủ tịch một hội đồng demo cụ thể |
| 6551071057–6551071060 | 4 | Đã nộp toàn văn, chờ GVHD duyệt |
| 6551071061–6551071064 | 4 | Đang làm, có các mức số báo cáo tuần khác nhau |
| 6551071065–6551071067 | 3 | Mới đăng ký |
| 6551071068–6551071070 | 3 | GVHD không cho bảo vệ |
| 6551071071–6551071073 | 3 | Đã được phân công vào các hội đồng demo |
| 6551071074 | 1 | Đã bảo vệ, đủ điểm nhưng chưa công bố: 8.30/B+/3.5 |
| 6551071075 | 1 | Đã công bố 8.30/B+/3.5, có đơn phúc khảo chờ xử lý |
| 6551071076 | 1 | Đã công bố 8.55/A/4.0, còn trong hạn phúc khảo lúc tạo dữ liệu |
| 6551071077–6551071078 | 2 | Không đạt: 4.00/F/0.0 |
| 6551071079–6551071080 | 2 | Đã hủy đăng ký |

Các sinh viên sử dụng tài khoản đã có `sv_<MSSV>`; bộ seed tài khoản gốc dùng mật khẩu demo `Utc2@123456`. Seed bổ sung không đặt lại mật khẩu hay thay đổi tài khoản hiện có.

## Kiểm tra nhanh

- Lịch học kỳ demo đã mở đăng ký đến **23:59:59 ngày 28/02/2027 (giờ Việt Nam)**; hạn nộp toàn văn 25/03/2027, bảo vệ 05–12/04/2027, kết thúc học kỳ 15/04/2027. Seed học kỳ dùng cùng các mốc này. Tải lại trang sau khi cập nhật lịch.
- Đóng rồi mở lại modal **Phân công SV**, hoặc tải lại trang, để lấy dữ liệu mới.
- Với các hội đồng cũ, có 16 sinh viên đủ điều kiện, chưa phân công sau khi vừa seed. Số lượng sẽ thay đổi khi thực hiện các thao tác test.
- Hội đồng `DEMO-HD-BM_CNPM`: test xung đột với MSSV `6551071053`, `6551071056`.
- Hội đồng `DEMO-HD-BM_HTTT_MANG`: test xung đột với MSSV `6551071054`.
- Hội đồng `DEMO-HD-BM_KHMT`: test xung đột với MSSV `6551071055`.
- Nhóm xung đột có thể đủ điều kiện ở hội đồng khác; điều kiện phải được tính theo hội đồng đang chọn. Các sinh viên khác có cùng GVHD với Chủ tịch cũng bị chặn ở hội đồng tương ứng.
- Dùng MSSV `6551071074` để test công bố điểm; `6551071075` để test xử lý phúc khảo; `6551071076` để test sinh viên gửi phúc khảo mới.
- Báo cáo mẫu là file thực tại `/demo/council-report.pdf`, nội dung được ghi rõ là tài liệu kiểm thử.

## Chạy lại

Từ `apps/backend`, trong PowerShell:

```powershell
$env:DEMO_SEED_CONFIRM='development'
pnpm seed:councils
```

Lệnh chỉ chạy với database local, không chạy ở production. Chỉ thêm hồ sơ còn thiếu cho dải MSSV trên; không reset hồ sơ đã test, không sửa 11 hồ sơ gốc. Bộ seed bổ sung liên kết theo giai đoạn, sau đó đánh dấu phiên bản hoàn tất để không ghi đè thao tác test về sau. Điểm và trạng thái hồ sơ được giữ nguyên; thời điểm tạo của 40 hồ sơ demo được sắp lại theo lịch sử mô phỏng. Chạy lần hai phải tạo mới 0 báo cáo/tệp/lịch sử/thông báo/audit. 11 hồ sơ gốc không thay đổi.

Luồng seed đầy đủ `prisma/seed.ts` cũng gọi module bổ sung này sau seed gốc. Muốn chỉ bổ sung các tình huống hội đồng, dùng `seed:councils` để giữ nguyên trạng thái dữ liệu hiện tại.


## Kiểm tra liên kết và trình tự nghiệp vụ

`seed:councils` tự chạy audit sau khi seed; lỗi liên kết làm lệnh thất bại. Bộ kiểm tra đối chiếu:

- Sinh viên → tài khoản → quyền STUDENT; lớp/ngành → đề tài → học kỳ; người đề xuất/GVHD/GVPB.
- Hồ sơ từ giai đoạn nộp toàn văn trở đi có đủ 15 báo cáo tuần được GVHD nhận xét. Hồ sơ đang thực hiện có 0–3 tuần để test thiếu tiến độ; mới đăng ký/hủy không bị tạo báo cáo giả cho đủ số.
- Báo cáo tuần và toàn văn có URL thật, metadata file PDF, kích thước/checksum và đúng tài khoản tải lên.
- Đề tài/hồ sơ/hội đồng/đơn điều chỉnh có lịch sử; các sự kiện mô phỏng được ghi audit với tiền tố `DEMO_` và `demo: true`, không giả làm thao tác người dùng thật.
- Hội đồng có Chủ tịch, Thư ký, thành viên; phân công gắn đúng học kỳ, GVHD không trùng Chủ tịch của hội đồng đã phân công.
- Hồ sơ đã chấm có đủ điểm từng thành viên/tiêu chí; điểm Hội đồng, tổng kết, thang 4 và điểm chữ được đối chiếu từ dữ liệu chi tiết.
- Hồ sơ đã công bố có audit và thông báo điểm; đơn phúc khảo chỉ gắn vào điểm đã công bố. Đơn điều chỉnh có ba nhánh chờ duyệt/duyệt/từ chối.
- Dữ liệu danh mục, quota, Rubric/tiêu chí và tài khoản có sẵn được sử dụng làm tiền đề. Không tự tạo dòng vô nghĩa trong các bảng cấu hình không liên quan.

Đã kiểm tra trên database local: audit trả `issues: []`; lần chạy lại không thêm bản ghi liên kết. Email không được gửi; các thông báo demo chỉ nằm trong database.
