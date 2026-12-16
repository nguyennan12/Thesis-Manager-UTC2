# Seed audit — 28/11/2026

## Phạm vi và kết quả

Đã đọc schema Prisma, seed runner, các seeder, service đăng ký/nộp báo cáo/chấm điểm và kiểm tra các thay đổi đang có trong working tree. Kết nối `.env` trỏ tới `localhost:5432/utc2_thesis_db`. Truy vấn chỉ đọc tới database thất bại với `28P01` (mật khẩu PostgreSQL không hợp lệ) khi chạy ngoài sandbox; vì vậy **không có số lượng bản ghi thực tế, không chạy seed, không xóa dữ liệu và không kiểm thử E2E**. Lệnh `pnpm --filter backend seed:audit` cũng không kết nối được trong sandbox (`EACCES`).

| Nhóm dữ liệu | Số bản ghi thực tế | Quan hệ phụ thuộc chính | Vấn đề phát hiện từ source | Trạng thái |
| --- | ---: | --- | --- | --- |
| Khoa, bộ môn, ngành, lớp, giảng viên, sinh viên | Chưa xác định | `academic.prisma` | Chưa xác minh DB | BLOCKED |
| Tài khoản, vai trò, quyền | Chưa xác định | `auth-rbac.prisma` | Chưa xác minh đăng nhập/phân quyền | BLOCKED |
| Học kỳ, đề tài, đăng ký | Chưa xác định | `academic.prisma`, `topics.prisma` | Học kỳ hiện tại đóng đăng ký 30/09/2026, nên không thể thử thao tác đăng ký ngày 28/11/2026 | PARTIAL |
| Báo cáo, kiểm tra trùng lặp | Chưa xác định | `progress.prisma`, `topics.prisma` | URL `/uploads/...pdf` chưa có tài nguyên được kiểm chứng; kết quả trùng lặp trong seed là số mô phỏng nhưng không có nhãn test nhất quán | PARTIAL |
| Hội đồng, phiếu điểm, phúc khảo | Chưa xác định | `councils.prisma`, `grading.prisma` | Hội đồng `HD-CNPM-01` đã `COMPLETED` dù lịch 25/12/2026 còn ở tương lai; `HD-CNPM-02/03/04` có lịch sau ngày kết thúc học kỳ 15/01/2027; nhiều hồ sơ đã có điểm tổng kết nhưng thiếu phiếu điểm chi tiết | PARTIAL |
| Thông báo, audit log | Chưa xác định | `system.prisma` | Thông báo trước đây bị nhân đôi mỗi lần seed; audit log được dựng như thao tác đã xảy ra | PARTIAL |

## Kiểm tra tính sẵn sàng theo chức năng

| Chức năng | Vai trò | Dữ liệu cần thiết | Kết quả thao tác thực tế | Trạng thái |
| --- | --- | --- | --- | --- |
| Đăng ký đề tài | Sinh viên | Học kỳ hiện tại còn hạn, đề tài duyệt, chỉ tiêu | Chưa thử; mốc đăng ký đã đóng | BLOCKED |
| Xét duyệt đề tài | Trưởng bộ môn/BCN khoa | Đề tài chờ xử lý và quyền đúng phạm vi | Chưa thử | NOT TESTED |
| Nộp/nhận xét tiến độ | Sinh viên/GVHD | Đăng ký hợp lệ, tuần thực hiện | Chưa thử | NOT TESTED |
| Nộp toàn văn/xét bảo vệ | Sinh viên/GVHD | Hồ sơ, tệp truy cập được | Chưa thử; tệp seed chưa được xác minh | BLOCKED |
| Lập hội đồng, phản biện, chấm điểm | Giáo vụ/GVPB/Hội đồng | Thành viên, lịch, phiếu điểm | Chưa thử; mâu thuẫn thời gian và phiếu điểm | BLOCKED |
| Tổng hợp/công bố/phúc khảo | Hội đồng/giáo vụ/sinh viên | Điểm thành phần, điểm cuối, ngày công bố | Chưa thử; ngày công bố 26/10/2026 trước ngày nộp 20/12/2026 | BLOCKED |

## Kịch bản nghiệp vụ và E2E

| Kịch bản | Dữ liệu liên kết cần có | Kết quả kiểm thử | Trạng thái |
| --- | --- | --- | --- |
| Từ đề xuất đến công bố kết quả | Đề tài → đăng ký → báo cáo → hội đồng → phiếu điểm → điểm cuối | Chưa chạy vì DB không xác thực được và seed hiện còn mâu thuẫn | BLOCKED |
| Tiếp tục hồ sơ đang chờ duyệt/đăng ký/nhận xét/chấm điểm | Hồ sơ đúng trạng thái, tài khoản có quyền, mốc thời gian hợp lệ | Chưa chạy | NOT TESTED |
| Kiểm thử từ chối truy cập sai phạm vi | Tài khoản của từng vai trò và dữ liệu khác phạm vi | Chưa chạy | NOT TESTED |

## Thay đổi đã thực hiện

- Seed runner yêu cầu `DATABASE_URL`, từ chối `NODE_ENV=production` và yêu cầu `DEMO_SEED_CONFIRM=development` trước khi ghi vào DB.
- Các điểm tổng kết sai được tính bằng cùng helper với service: `9.35`, `6.60`, `8.05`, `4.70`; điểm chữ `A+` không có trong quy tắc nên đổi thành `A`.
- Thông báo seed không được tạo trùng khi chạy lại. Bỏ audit log giả.
- Thêm `pnpm --filter backend seed:audit` để in số bản ghi mỗi bảng và một số lỗi quan hệ/nghiệp vụ bằng transaction chỉ đọc.

`pnpm --filter backend exec tsc --noEmit` và `git diff --check` đã qua. Các phần còn lại trong bảng chưa được đánh dấu PASS vì chưa kiểm thử thực tế.

## Điều kiện để hoàn tất

Trỏ `DATABASE_URL` tới database development/test có thông tin xác thực hợp lệ, chạy `pnpm --filter backend seed:audit` và lưu kết quả trước khi thay đổi dữ liệu. Sau đó cần sửa lại trục thời gian nhiều học kỳ, tạo tệp demo thực sự truy cập được, hoàn thiện phiếu điểm và các quan hệ cho hồ sơ kết thúc, chạy seed trên DB test độc lập rồi thực hiện E2E với từng vai trò. Chỉ đặt `DEMO_SEED_CONFIRM=development` sau khi xác định DB đích là dữ liệu có thể thay thế.
