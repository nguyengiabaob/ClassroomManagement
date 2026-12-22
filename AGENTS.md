# Quy tắc cho Agent – ClassroomManagement

## Tự động bàn giao kiểm thử cho Tester (`bot:Tester`)

Mỗi khi chủ sở hữu gõ tin nhắn có từ `test` (hoặc sau khi sửa xong và yêu cầu test), agent làm việc trên repo `ClassroomManagement` phải tự động chạy lệnh sau để đánh thức `Tester` kiểm thử và báo đánh giá về chat của Tester:

```powershell
orca orchestration send --to bot:Tester --type handoff --subject 'Test ClassroomManagement' --body '<tóm tắt file/tính năng vừa sửa và nội dung cần kiểm thử>'
```

### Quy định bắt buộc khi chạy lệnh

1. **Thay nội dung thực tế:** Thay toàn bộ phần trong dấu `<...>` bằng tóm tắt thực tế các file/tính năng vừa thay đổi và các nội dung cần kiểm thử.
2. **Bảo mật thông tin:** Tuyệt đối không đưa secret, token, password hoặc dữ liệu nhạy cảm vào `--body`.
3. **Escape dấu nháy đơn trong PowerShell:** Khi bọc giá trị bằng dấu nháy đơn (`'...'`) trong PowerShell, phải escape mọi dấu nháy đơn bên trong thành hai dấu nháy đơn (`''`).

### Ví dụ lệnh PowerShell

Ví dụ bàn giao sau khi chỉnh sửa giao diện đăng nhập và dashboard (có minh họa escape dấu nháy đơn `''`):

```powershell
orca orchestration send --to bot:Tester --type handoff --subject 'Test ClassroomManagement' --body 'Đã cập nhật client/src/features/login/LoginPage.tsx và client/src/features/dashboard/DashboardPage.tsx: sửa layout trang đăng nhập và thông báo lỗi ''Tài khoản không hợp lệ''. Cần kiểm thử luồng đăng nhập, hiển thị thông báo lỗi và giao diện Dashboard trên desktop/mobile.'
```
