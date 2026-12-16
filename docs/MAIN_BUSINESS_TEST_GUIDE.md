# Hướng dẫn test các luồng nghiệp vụ chính

Đối chiếu với source ngày 16/12/2026. Đây là kịch bản test thủ công và kết quả mong đợi; không phải biên bản đã chạy toàn bộ các luồng.

## Chuẩn bị

- Chạy backend, frontend, PostgreSQL và Redis theo cấu hình của project.
- Dùng dữ liệu test và đặt tên đề tài/hội đồng có tiền tố `TEST_` để dễ tìm lại.
- Dùng nút **Chuyển tài khoản** trên bản development. Bản production không có nút này.
- Chọn đúng GVHD, giảng viên phản biện và thành viên hội đồng của hồ sơ đang test; một tài khoản giảng viên không đại diện cho tất cả các vai trò.
- Ghi lại `topicId`, `registrationId`, `reportId`, `councilId`, `appealId` từ response API trong DevTools → Network. Các API nhận ID dạng UUID, không phải mã đề tài/MSSV.
- Sau mỗi thao tác, tải lại trang để kiểm tra dữ liệu đã lưu. Nếu chuyển tài khoản mà thấy dữ liệu người trước, tải lại trang và ghi nhận lỗi cache nếu tái hiện được.
- Để test từ đầu, cần sinh viên chưa có đăng ký trong học kỳ hiện tại, trạng thái `STUDYING`, GPA ≥ 2.0 và tín chỉ tích lũy ≥ 105. Cổng đăng ký phải đang trong khoảng thời gian được cấu hình; đề tài và GVHD còn chỉ tiêu.
- Tài khoản `sv_6551071001` đã có hồ sơ bảo vệ, phù hợp test công bố điểm/phúc khảo hơn là đăng ký từ đầu. Không nộp lại báo cáo toàn văn bằng hồ sơ này khi chỉ muốn xem điểm, vì thao tác nộp sẽ đổi trạng thái hồ sơ.

| Vai trò | Tài khoản mẫu trong source | Dùng để test |
|---|---|---|
| Giảng viên | `gv_mienpt` | Đề xuất đề tài; các thao tác chấm chỉ khi được phân công |
| Trưởng bộ môn | `hod_cnpm`, `hod_httt` | Duyệt cấp 1 đúng bộ môn, phân công phản biện |
| Trưởng khoa | `dean_cntt` | Duyệt cấp 2, quyết định phúc khảo |
| Giáo vụ | `gvk_cntt` | Phân công hội đồng, công bố kết quả |
| Sinh viên | `sv_6551071001` | Bảng điểm đã có dữ liệu trong database local được kiểm tra trước đó |
| Sinh viên tình huống mẫu | `sv_6551071013`, `sv_6551071014`, `sv_6551071019` | Dự kiến: chưa đủ điều kiện, thiếu báo cáo, phúc khảo; cần đối chiếu dữ liệu database trước khi dùng |

Tên tình huống trên nút chuyển tài khoản là nhãn viết sẵn, không bảo đảm trạng thái database hiện tại giống seed.

## 1. Đề xuất và phê duyệt đề tài hai cấp

1. Giảng viên → **Đề tài & Hướng dẫn** → tạo đề tài `TEST_QuanLyThuVien`, chọn ngành đào tạo và nhập các trường bắt buộc.
2. Bấm **Gửi Thẩm Định**: frontend tạo nháp rồi gọi bước gửi duyệt. Trạng thái cuối phải là `PENDING_REVIEW`, có toast thành công.
3. Nếu test qua API, dùng `POST /api/v1/topics` để tạo `DRAFT`, sau đó `PATCH /api/v1/topics/{topicId}/submit` bằng tài khoản người đề xuất.
4. Trưởng bộ môn đúng bộ môn → **Thẩm định đề tài** → duyệt: chuyển `PENDING_REVIEW` → `PENDING_DEAN`.
5. Trưởng khoa → **Phê duyệt đề tài cấp 2** → duyệt: chuyển `PENDING_DEAN` → `APPROVED`.
6. Sinh viên → **Đăng ký đề tài** → tìm đề tài vừa duyệt.

**Đạt:** đúng thứ tự trạng thái; sinh viên thấy đề tài được phép đăng ký. Test riêng một đề tài bị từ chối để kiểm tra lý do và trạng thái `REJECTED`.

**Test lỗi:** duyệt cấp 2 trước cấp 1; trưởng bộ môn khác bộ môn duyệt; sinh viên gọi API tạo/duyệt đề tài. Phải bị từ chối.

**Kiểm tra form:** để trống tên/mô tả/mục tiêu hoặc chưa chọn ngành phải hiện toast ngay trên modal và không gửi API. Payload dùng `requirements`, `majorId`; không có `requiredSkills`. Nếu gửi thẩm định lỗi sau khi đã tạo nháp, thử lại phải tiếp tục cùng nháp, không tạo thêm đề tài. Có thể dùng Swagger `/api/docs` hoặc Scalar `/api/reference` trên backend với body mẫu:

```json
{
  "titleVi": "TEST_QuanLyThuVien",
  "description": "Đề tài phục vụ kiểm thử",
  "objectives": "Quản lý sách và phiếu mượn",
  "requirements": "TypeScript, PostgreSQL",
  "topicType": "MAJOR",
  "majorId": "<UUID ngành hiện có>",
  "maxStudents": 1
}
```

Tạo thành công phải có cả audit `TOPIC_CREATED` và `TOPIC_SUBMITTED`; trường ngành và yêu cầu công nghệ phải lưu đúng trong database.

## 2. Đăng ký và hủy đăng ký

1. Dùng sinh viên đủ điều kiện, chưa có đăng ký → **Đăng ký đề tài**.
2. Chọn đề tài `APPROVED` còn chỗ → đăng ký.
3. Kiểm tra hồ sơ của sinh viên có đúng đề tài, GVHD và trạng thái `REGISTERED`.
4. Đăng ký thêm đề tài khác trong cùng học kỳ: phải bị chặn.
5. Dùng một hồ sơ test riêng, hủy lúc còn `REGISTERED` và cổng đăng ký còn mở; nếu UI không có nút, gọi `DELETE /api/v1/registrations/{registrationId}/cancel`.

**Đạt:** hồ sơ tạo đúng; đề tài đủ số người chuyển `ASSIGNED`; hủy thành công chuyển hồ sơ `CANCELLED`.

**Test lỗi:** GPA dưới 2.0; dưới 105 tín chỉ; hết hạn đăng ký; đề tài chưa duyệt/đã đầy; GVHD hết chỉ tiêu; hủy hồ sơ đã `IN_PROGRESS`. Chuẩn bị từng dữ liệu riêng và kiểm tra thông báo tương ứng. Không xem thông báo hết hạn là lỗi chương trình khi thời gian cấu hình đã hết.

## 3. Báo cáo tuần và nhận xét GVHD

Khi reload trực tiếp một trang nghiệp vụ, layout khôi phục tài khoản từ `/auth/me` trước khi hiển thị menu hoặc kiểm tra quyền. Với tài khoản Trưởng bộ môn, trang `/management/topics` có cột **GV Phản Biện**; phân công đã lưu phải còn tên GVPB và nút **Đổi GVPB** sau reload. Mở lại form phải chọn sẵn đúng GVPB hiện tại.

1. Sinh viên đã `REGISTERED` → **Báo cáo tiến độ** → chọn một tuần chưa nộp, nhập công việc đã làm và kế hoạch tiếp theo → gửi.
2. Kiểm tra báo cáo `PENDING`; hồ sơ từ `REGISTERED` chuyển `IN_PROGRESS`.
3. Nộp lại cùng tuần: phải bị chặn.
4. GVHD → **Báo cáo tuần sinh viên** (`/lecturer/progress`) → chọn sinh viên → **Xem & nhận xét** ở tuần đã nộp. Đọc nội dung, mở tài liệu nếu có, chọn mức hoàn thành và nhập nhận xét → **Lưu nhận xét**. Nút nhận xét/Xem tất cả trên tổng quan cũng dẫn đến trang này. API tương ứng là `PATCH /api/v1/progress/reports/{reportId}/review`:

```json
{"completionLevel":"ĐẠT","advisorFeedback":"Đã kiểm tra kết quả tuần test"}
```

5. Sinh viên tải lại lịch sử: thấy nhận xét, mức hoàn thành và trạng thái `REVIEWED`.

**Test lỗi:** tuần 0/16; giảng viên không phải GVHD nhận xét; hồ sơ `DISQUALIFIED`/`FAILED` nộp báo cáo.

**Đối chiếu:** trang báo cáo và tổng quan lấy dữ liệu thật từ `GET /api/v1/progress/advised-reports`, giới hạn sinh viên do GVHD đang đăng nhập hướng dẫn trong học kỳ hiện tại. Sinh viên chưa nộp báo cáo vẫn có trong danh sách với 0/15 tuần. Cảnh báo hiện đánh dấu theo tổng số báo cáo `< 2`, chưa phải tính chính xác hai tuần liên tiếp không nộp.

## 4. Nộp toàn văn và xét điều kiện bảo vệ

1. Sinh viên đang thực hiện → **Nộp báo cáo toàn văn** → tải file test hoặc nhập liên kết báo cáo → xác nhận.
2. Kiểm tra `reportSubmissionUrl`, thời điểm nộp và trạng thái `SUBMITTED`.
3. GVHD của hồ sơ → **Duyệt điều kiện bảo vệ** → chọn sinh viên → nhập điểm quá trình **8.0**, nhận xét, chọn đủ điều kiện → lưu.
4. Kiểm tra `scoreProcess = 8.0`, `isQualifiedForDefense = true`, trạng thái `QUALIFIED_DEFENSE`.
5. Dùng hồ sơ khác, chọn không đủ điều kiện: phải chuyển `DISQUALIFIED`.

**Test lỗi:** hồ sơ mới đăng ký/đang thực hiện chưa nộp toàn văn không được xét duyệt; thiếu đường dẫn/thời điểm nộp; điểm trống/dưới 0/trên 10; chưa chọn quyết định; giảng viên khác GVHD xét duyệt. Hồ sơ mới phải hiện **Chưa chấm**, **Chưa nộp toàn văn**, không tự có điểm 8.5 hay tài liệu/nhận xét mẫu. Cờ `isQualifiedForDefense = false` trước xét duyệt không phải kết quả không đạt.

**Kiểm tra chức năng đã gỡ:** không còn thẻ/cột/chỉ số đạo văn; nộp báo cáo không gọi API kiểm tra; không tạo bảng kết quả hoặc quyền cũ. API `GET /api/v1/submissions/{registrationId}/plagiarism` không còn route.

## 5. Phân công và chấm phản biện

1. Trưởng bộ môn → **Thẩm định đề tài** → phân công GVPB khác GVHD.
2. Đăng nhập đúng GVPB → **Chấm điểm phản biện** → tìm sinh viên → nhập **7.0**, nhận xét → lưu.
3. Kiểm tra backend lưu `scoreReviewer = 7.0`.

**Test lỗi:** chọn GVHD làm GVPB; giảng viên không được phân công nhập điểm; nhập điểm ngoài 0–10. Phải bị chặn.

## 6. Thành lập hội đồng và phân công sinh viên

1. Giáo vụ → **Phân công Hội đồng bảo vệ** → tạo hội đồng `TEST_HD_01`.
2. Chọn ba giảng viên khác nhau, có Chủ tịch và Thư ký; nhập ngày, phòng, giờ.
3. Phân công sinh viên đã `QUALIFIED_DEFENSE` vào hội đồng. Chủ tịch không được là GVHD của sinh viên đó.
4. Kiểm tra sinh viên và thành viên thấy hội đồng được phân công.

**Test lỗi:** dưới ba thành viên; thiếu Chủ tịch/Thư ký; trùng mã hội đồng; cùng ngày/phòng và đúng cùng giờ bắt đầu–kết thúc; phân công sinh viên chưa đủ điều kiện; chọn GVHD làm Chủ tịch.

**Giới hạn hiện tại:** backend tìm xung đột lịch theo giờ bắt đầu/kết thúc bằng nhau; ca 08:00–10:00 và 09:00–11:00 cần test riêng và ghi nhận nếu vẫn được chấp nhận.

## 7. Chấm hội đồng → tổng kết → xếp loại

1. Đăng nhập từng giảng viên là thành viên hội đồng → **Phiếu điểm hội đồng** → chọn đúng sinh viên.
2. Nhập **9.0 cho tất cả tiêu chí của tất cả thành viên** → lưu từng phiếu. Không dùng điểm mặc định 8.5 nếu chưa chủ động kiểm tra.
3. Khi GVHD = **8.0**, GVPB = **7.0**, điểm Hội đồng = **9.0**, bấm tính/chốt tổng kết.
4. Giáo vụ → **Tổng hợp điểm & Phúc khảo** → kiểm tra:

```text
Tổng kết = 8×0.3 + 7×0.2 + 9×0.5 = 8.30
Thang 4 = 3.5; Điểm chữ = B+; Trạng thái = COMPLETED
```

**Test lỗi:** thiếu điểm quá trình; thiếu điểm phản biện; chưa có điểm tiêu chí; người ngoài hội đồng gửi phiếu chấm. Phải bị từ chối.

**Test riêng lỗi trọng số đã biết:** đặt các tiêu chí có điểm khác nhau. Frontend đang xem trước theo trọng số Rubric; backend chốt bằng trung bình cộng mọi điểm tiêu chí. Ví dụ hai tiêu chí 80%/20%, điểm 10/0: frontend 8.0, backend 5.0. Đánh dấu lỗi này, không coi sự khác biệt là kết quả đúng nghiệp vụ. Backend cũng chưa kiểm tra đủ phiếu của mọi thành viên trước khi tính.

## 8. Công bố và xem bảng điểm

1. Trước công bố, sinh viên → **Bảng điểm & Kết quả**: thấy trạng thái chờ công bố, các điểm bị ẩn. Đây là hành vi hiện tại của backend.
2. Giáo vụ → **Tổng hợp điểm & Phúc khảo** → tìm đúng MSSV → **Công bố điểm**.
3. Kiểm tra `gradesPublishedAt` có thời điểm.
4. Quay lại sinh viên, tải lại trang: thấy điểm thành phần, tổng kết, thang 4, điểm chữ và chi tiết phiếu.
5. Công bố lại cùng hồ sơ: thời điểm công bố ban đầu phải giữ nguyên.

**Đạt:** chưa công bố không lộ điểm; công bố xong sinh viên xem được. Database local được kiểm tra trước đó có MSSV `6551071001`: tổng kết 8.55/A, 12 điểm tiêu chí nhưng chưa công bố. Kiểm tra lại dữ liệu trước thao tác vì trạng thái có thể đã thay đổi.

**Lưu ý:** hook bảng điểm đang tải Rubric với năm học cố định `2025-2026`. Nếu đã công bố mà điểm tổng có, chi tiết thiếu, kiểm tra `criterionId` đã chấm có thuộc bộ Rubric đang hiển thị hay không. Dashboard còn fallback 8.55/A; không dùng riêng dashboard làm bằng chứng test đạt.

## 9. Phúc khảo

1. Dùng hồ sơ đã công bố chưa quá bảy ngày → sinh viên **Bảng điểm & Kết quả** → nhập lý do → gửi phúc khảo.
2. Gửi thêm đơn khi đơn cũ còn `PENDING`/`PROCESSING`: phải bị chặn.
3. Giáo vụ → **Tổng hợp điểm & Phúc khảo** → xem được đơn.
4. Trưởng khoa → cùng màn hình → quyết định chấp nhận hoặc từ chối, nhập nhận xét.
5. Nếu chấp nhận đổi tổng kết, với ví dụ luồng 7 có thể nhập **8.50**. Backend suy ra Hội đồng **9.40**, điểm chữ **A**, thang 4 **4.0**.
6. Sinh viên tải lại: thấy trạng thái đơn và kết quả mới. Với đơn bị từ chối, điểm phải giữ nguyên.

**Test lỗi:** chưa công bố; quá bảy ngày; đơn đã giải quyết; Giáo vụ tự quyết định đơn thay Trưởng khoa; điểm mới suy ra điểm Hội đồng ngoài 0–10.

## 10. Đơn xin điều chỉnh

1. Sinh viên có đăng ký → **Đơn xin điều chỉnh** → nhập loại đơn và lý do → gửi.
2. Kiểm tra đơn `PENDING`; gửi thêm đơn trong lúc đang chờ phải bị chặn.
3. Backend có API cho Giáo vụ/Trưởng khoa duyệt hoặc từ chối: `PATCH /api/v1/registrations/change-requests/{id}/review`, body `{"isApproved":true}` hoặc `{"isApproved":false,"rejectionReason":"Lý do test"}`.
4. Với đổi đề tài, gửi loại `CHANGE_TOPIC` cùng `requestedData: {"newTopicId":"<UUID đề tài mới>"}`; sau duyệt phải kiểm tra đề tài và GVHD trong hồ sơ thực sự đổi.

**Chỗ chưa hoàn thiện:** form mặc định chọn `CHANGE_TITLE`, trong khi backend chỉ nhận `CHANGE_TOPIC`, `CHANGE_ADVISOR`, `EXTENSION`; vì vậy đổi tên có thể bị 400. Form hiện gửi `requestedData: {newTitle}`; backend chỉ thực hiện cập nhật hồ sơ cho `CHANGE_TOPIC` có `newTopicId`. Chưa có màn hình quản trị riêng cho duyệt các đơn này. Không kết luận đổi tên/đổi GVHD đã hoạt động chỉ vì trạng thái đơn chuyển `APPROVED`.

## Ghi nhận kết quả

Mỗi case ghi: tài khoản/vai trò, mã hồ sơ, điều kiện ban đầu, bước thao tác, kết quả mong đợi, kết quả thực tế, HTTP status/response, PASS/FAIL và ảnh nếu lỗi.

Phân biệt ba loại kết quả: **PASS** (đúng nghiệp vụ), **FAIL** (hành vi sai), **BLOCKED** (thiếu tài khoản, dữ liệu hoặc bước UI/API chưa hoàn thiện). Hướng dẫn này không chạy seed, công bố điểm hay sửa dữ liệu.
