package com.f2r.payroll.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestTemplate;

import java.util.HashMap;
import java.util.Map;

@Service
public class TelegramService {

    @Value("${telegram.bot.token}")
    private String botToken;

    @Value("${telegram.bot.chat-id}")
    private String chatId;

    private final RestTemplate restTemplate = createRestTemplate();

    private static RestTemplate createRestTemplate() {
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory();
        factory.setConnectTimeout(5000);
        factory.setReadTimeout(10000);
        return new RestTemplate(factory);
    }

    public void sendMessage(String message) {
        sendMessageToChat(this.chatId, message);
    }

    public void sendMessageToChat(String targetChatId, String message) {
        if (targetChatId == null || targetChatId.isEmpty() || "REPLACE_ME".equals(targetChatId)) {
            System.out.println("Telegram chat ID is not configured. Message: " + message);
            return;
        }

        try {
            String url = "https://api.telegram.org/bot" + botToken + "/sendMessage";

            Map<String, String> payload = new HashMap<>();
            payload.put("chat_id", targetChatId);
            payload.put("text", message);
            payload.put("parse_mode", "HTML");

            restTemplate.postForObject(url, payload, String.class);
        } catch (Exception e) {
            System.err.println("Lỗi gửi tin nhắn Telegram: " + e.getMessage());
        }
    }

    public void sendAdvanceRequestNotification(Long requestId, String fullName, String empId, Double amount, String reason) {
        sendAdvanceRequestNotification(requestId, fullName, empId, amount, reason, null, null, null, 0, 0);
    }

    public void sendAdvanceRequestNotification(
            Long requestId,
            String fullName,
            String empId,
            Double amount,
            String reason,
            java.math.BigDecimal totalWage,
            java.math.BigDecimal totalAdvance,
            java.math.BigDecimal actualReceived,
            int month,
            int year) {
        if (chatId == null || chatId.isEmpty() || "REPLACE_ME".equals(chatId)) {
            return;
        }

        try {
            String url = "https://api.telegram.org/bot" + botToken + "/sendMessage";

            StringBuilder sb = new StringBuilder();
            sb.append(String.format(
                "🚨 <b>YÊU CẦU ỨNG LƯƠNG MỚI</b> 🚨\n\n" +
                "👤 <b>Nhân viên:</b> %s (<code>%s</code>)\n" +
                "💰 <b>Số tiền xin ứng:</b> <b>%,.0f VNĐ</b>\n" +
                "📝 <b>Lý do:</b> %s\n",
                fullName, empId, amount, reason != null ? reason : "Không có"
            ));

            if (actualReceived != null && month > 0 && year > 0) {
                sb.append("\n━━━━━━━━━━━━━━━━━━━━\n");
                sb.append(String.format("📊 <b>Bảng lương tháng %d/%d hiện tại:</b>\n", month, year));
                if (totalWage != null) {
                    sb.append(String.format("• Tổng lương: <b>%,.0f VNĐ</b>\n", totalWage));
                }
                if (totalAdvance != null) {
                    sb.append(String.format("• Đã tạm ứng: <b>%,.0f VNĐ</b>\n", totalAdvance));
                }
                sb.append(String.format("👉 <b>Thực nhận còn lại: <u>%,.0f VNĐ</u></b>\n", actualReceived));

                if (amount != null && java.math.BigDecimal.valueOf(amount).compareTo(actualReceived) > 0) {
                    sb.append("\n⚠️ <b>CẢNH BÁO: Số tiền xin ứng VƯỢT QUÁ số dư thực nhận hiện tại!</b>\n");
                }
            }

            sb.append("\n<i>Bấm nút bên dưới hoặc nhắn <b>đã ứng</b> / <b>từ chối</b> để xử lý:</i>");
            String message = sb.toString();

            Map<String, Object> payload = new HashMap<>();
            payload.put("chat_id", chatId);
            payload.put("text", message);
            payload.put("parse_mode", "HTML");

            // Tạo nút bấm tương tác
            java.util.List<java.util.List<Map<String, String>>> inlineKeyboard = new java.util.ArrayList<>();
            java.util.List<Map<String, String>> row = new java.util.ArrayList<>();

            Map<String, String> btnPay = new HashMap<>();
            btnPay.put("text", "✅ Đã ứng (Duyệt)");
            btnPay.put("callback_data", "PAY_REQ:" + requestId);

            Map<String, String> btnReject = new HashMap<>();
            btnReject.put("text", "❌ Từ chối");
            btnReject.put("callback_data", "REJ_REQ:" + requestId);

            row.add(btnPay);
            row.add(btnReject);
            inlineKeyboard.add(row);

            Map<String, Object> replyMarkup = new HashMap<>();
            replyMarkup.put("inline_keyboard", inlineKeyboard);
            payload.put("reply_markup", replyMarkup);

            restTemplate.postForObject(url, payload, String.class);
        } catch (Exception e) {
            System.err.println("Lỗi gửi thông báo có nút bấm: " + e.getMessage());
        }
    }

    public void editMessageText(String targetChatId, Long messageId, String newText) {
        try {
            String url = "https://api.telegram.org/bot" + botToken + "/editMessageText";

            Map<String, Object> payload = new HashMap<>();
            payload.put("chat_id", targetChatId);
            payload.put("message_id", messageId);
            payload.put("text", newText);
            payload.put("parse_mode", "HTML");

            restTemplate.postForObject(url, payload, String.class);
        } catch (Exception e) {
            System.err.println("Lỗi cập nhật tin nhắn Telegram: " + e.getMessage());
        }
    }

    public void answerCallbackQuery(String callbackQueryId, String text) {
        try {
            String url = "https://api.telegram.org/bot" + botToken + "/answerCallbackQuery";

            Map<String, Object> payload = new HashMap<>();
            payload.put("callback_query_id", callbackQueryId);
            if (text != null && !text.isEmpty()) {
                payload.put("text", text);
            }

            restTemplate.postForObject(url, payload, String.class);
        } catch (Exception e) {
            System.err.println("Lỗi phản hồi callback query: " + e.getMessage());
        }
    }

    public String getBotToken() {
        return botToken;
    }

    public String getChatId() {
        return chatId;
    }
}
