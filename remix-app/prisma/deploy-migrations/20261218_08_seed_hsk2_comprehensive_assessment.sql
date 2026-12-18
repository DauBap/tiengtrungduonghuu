DO $seed$
DECLARE
  v_course_id TEXT;
  v_course_count INTEGER;
  v_order INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER, MIN("id")
  INTO v_course_count, v_course_id
  FROM "Course"
  WHERE "code" = 'HSK2-3.0';

  IF v_course_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one HSK2-3.0 course, found %', v_course_count;
  END IF;

  LOCK TABLE "Lesson", "CourseReviewSet", "CourseAssessment" IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessment"
    WHERE "id" = 'hsk2comprehensiveassessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề ôn tập HSK 2 (3.0) – bám sát Giáo trình New HSK 2')
  ) THEN
    RAISE EXCEPTION 'HSK 2 comprehensive assessment already exists; refusing to duplicate it';
  END IF;

  SELECT GREATEST(
    COALESCE((SELECT MAX("order") FROM "Lesson" WHERE "courseId" = v_course_id), 0),
    COALESCE((SELECT MAX("order") FROM "CourseReviewSet" WHERE "courseId" = v_course_id), 0),
    COALESCE((SELECT MAX("order") FROM "CourseAssessment" WHERE "courseId" = v_course_id), 0)
  ) + 1
  INTO v_order;

  INSERT INTO "CourseAssessment" (
    "id", "courseId", "createdById", "title", "description", "status",
    "order", "settings", "createdAt", "updatedAt"
  )
  VALUES (
    'hsk2comprehensiveassessment20261218',
    v_course_id,
    NULL,
    'Đề ôn tập HSK 2 (3.0) – bám sát Giáo trình New HSK 2',
    $description$90 câu · 120 phút. Tổng hợp từ vựng và ngữ pháp trong 15 bài Giáo trình New HSK 2 (新HSK教程2) cùng từ vựng HSK 1. Không sử dụng từ vượt khung được đánh dấu ★ trong sách.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":120,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk2revs01', 'hsk2comprehensiveassessment20261218', 'Phần 1: Trắc nghiệm khách quan', 'Câu 1–38 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk2revs02', 'hsk2comprehensiveassessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 39–50 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk2revs03', 'hsk2comprehensiveassessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 51–60 · Giáo viên chấm.', NULL, 3),
  ('hsk2revs04', 'hsk2comprehensiveassessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 61–70 · Giáo viên chấm.', NULL, 4),
  ('hsk2revs05', 'hsk2comprehensiveassessment20261218', 'Phần 5: Đọc hiểu đoạn văn', 'Câu 71–82 · Hai đoạn đọc, gồm câu đúng/sai và trắc nghiệm.', $stimulus$Đoạn 1
我叫安妮，今年二十岁，是北京大学的学生。我从小就喜欢中国，去年我来北京学习汉语。我住的地方离学校不太远，我每天走路去学校，二十分钟就到了。我们班的老师很好，经常帮我们。同学们也都很好。第一个月，汉语课我很多都没听懂，因为老师说得太快了。现在我已经能听懂老师说的话了。我希望以后能去中国很多地方旅游。

Wǒ jiào Ānnī, jīnnián èrshí suì, shì Běijīng Dàxué de xuésheng. Wǒ cóngxiǎo jiù xǐhuan Zhōngguó, qùnián wǒ lái Běijīng xuéxí Hànyǔ. Wǒ zhù de dìfang lí xuéxiào bú tài yuǎn, wǒ měi tiān zǒulù qù xuéxiào, èrshí fēnzhōng jiù dào le. Wǒmen bān de lǎoshī hěn hǎo, jīngcháng bāng wǒmen. Tóngxuémen yě dōu hěn hǎo. Dì yī ge yuè, Hànyǔ kè wǒ hěn duō dōu méi tīngdǒng, yīnwèi lǎoshī shuō de tài kuài le. Xiànzài wǒ yǐjīng néng tīngdǒng lǎoshī shuō de huà le. Wǒ xīwàng yǐhòu néng qù Zhōngguó hěn duō dìfang lǚyóu.

Đoạn 2
上个星期六，我和朋友一起去西安旅游了。我们是坐火车去的，在路上坐了五个多小时。那天是晴天，不冷也不热。我们去了很多地方，吃了很多好吃的，还买了很多东西。晚上我们住在一家酒店，酒店离火车站很近，里面很大，也不贵。虽然这次旅游有点儿累，但是我们都玩儿得很快乐。

Shàng ge xīngqīliù, wǒ hé péngyou yìqǐ qù Xī'ān lǚyóu le. Wǒmen shì zuò huǒchē qù de, zài lùshang zuòle wǔ ge duō xiǎoshí. Nà tiān shì qíngtiān, bù lěng yě bú rè. Wǒmen qùle hěn duō dìfang, chīle hěn duō hǎochī de, hái mǎile hěn duō dōngxi. Wǎnshang wǒmen zhù zài yì jiā jiǔdiàn, jiǔdiàn lí huǒchēzhàn hěn jìn, lǐmiàn hěn dà, yě bú guì. Suīrán zhè cì lǚyóu yǒudiǎnr lèi, dànshì wǒmen dōu wánr de hěn kuàilè.$stimulus$, 5),
  ('hsk2revs06', 'hsk2comprehensiveassessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 83–89 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk2revs07', 'hsk2comprehensiveassessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 90 · Bài viết được giáo viên chấm theo rubric 10 điểm.', NULL, 7);

INSERT INTO "CourseAssessmentQuestion" (
  "id", "sectionId", "type", "prompt", "payload", "explanation",
  "order", "points", "required", "settings"
)
SELECT
  question.id,
  question.section_id,
  question.question_type::"CourseAssessmentQuestionType",
  question.prompt,
  question.payload,
  NULL,
  question.question_order,
  question.points,
  TRUE,
  '{}'::jsonb
FROM jsonb_to_recordset($questions$[
  {"id":"hsk2revq001","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “准备” là:","payload":{"options":[{"order":0,"content":"A. zhǔnbei","isCorrect":false},{"order":1,"content":"B. zǔnbèi","isCorrect":false},{"order":2,"content":"C. zhǔnbèi","isCorrect":true},{"order":3,"content":"D. zhǔnpèi","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk2revq002","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “眼睛” là:","payload":{"options":[{"order":0,"content":"A. yǎnjing","isCorrect":true},{"order":1,"content":"B. yǎnjīng","isCorrect":false},{"order":2,"content":"C. yánjing","isCorrect":false},{"order":3,"content":"D. yǎnqing","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk2revq003","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Từ nào có nghĩa là “sân bay”?","payload":{"options":[{"order":0,"content":"A. 车站 (chēzhàn)","isCorrect":false},{"order":1,"content":"B. 饭馆 (fànguǎn)","isCorrect":false},{"order":2,"content":"C. 商场 (shāngchǎng)","isCorrect":false},{"order":3,"content":"D. 机场 (jīchǎng)","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk2revq004","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Nghĩa của động từ “介绍” (jièshào) là:","payload":{"options":[{"order":0,"content":"A. Giúp đỡ","isCorrect":false},{"order":1,"content":"B. Giới thiệu","isCorrect":true},{"order":2,"content":"C. Chuẩn bị","isCorrect":false},{"order":3,"content":"D. Hy vọng","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk2revq005","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Từ nào có nghĩa là “hy vọng”?","payload":{"options":[{"order":0,"content":"A. 记得 (jìde)","isCorrect":false},{"order":1,"content":"B. 告诉 (gàosu)","isCorrect":false},{"order":2,"content":"C. 希望 (xīwàng)","isCorrect":true},{"order":3,"content":"D. 准备 (zhǔnbèi)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2revq006","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. 我买了两___裤子。\nWǒ mǎile liǎng ___ kùzi.","payload":{"options":[{"order":0,"content":"A. 本 (běn)","isCorrect":false},{"order":1,"content":"B. 杯 (bēi)","isCorrect":false},{"order":2,"content":"C. 位 (wèi)","isCorrect":false},{"order":3,"content":"D. 条 (tiáo)","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk2revq007","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. Từ trái nghĩa với “远” (yuǎn) là:","payload":{"options":[{"order":0,"content":"A. 高 (gāo)","isCorrect":false},{"order":1,"content":"B. 近 (jìn)","isCorrect":true},{"order":2,"content":"C. 快 (kuài)","isCorrect":false},{"order":3,"content":"D. 慢 (màn)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk2revq008","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. Từ trái nghĩa với “快” (kuài) là:","payload":{"options":[{"order":0,"content":"A. 累 (lèi)","isCorrect":false},{"order":1,"content":"B. 坏 (huài)","isCorrect":false},{"order":2,"content":"C. 慢 (màn)","isCorrect":true},{"order":3,"content":"D. 晴 (qíng)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk2revq009","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 他篮球打___很好。\nTā lánqiú dǎ ___ hěn hǎo.","payload":{"options":[{"order":0,"content":"A. 得 (de)","isCorrect":true},{"order":1,"content":"B. 的 (de)","isCorrect":false},{"order":2,"content":"C. 地 (de)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk2revq010","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 她高高兴兴___回家了。\nTā gāogāoxìngxìng ___ huí jiā le.","payload":{"options":[{"order":0,"content":"A. 的 (de)","isCorrect":false},{"order":1,"content":"B. 地 (de)","isCorrect":true},{"order":2,"content":"C. 得 (de)","isCorrect":false},{"order":3,"content":"D. 着 (zhe)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk2revq011","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 今天___昨天冷。\nJīntiān ___ zuótiān lěng.","payload":{"options":[{"order":0,"content":"A. 比 (bǐ)","isCorrect":true},{"order":1,"content":"B. 跟 (gēn)","isCorrect":false},{"order":2,"content":"C. 从 (cóng)","isCorrect":false},{"order":3,"content":"D. 离 (lí)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk2revq012","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 我家___学校很近。\nWǒ jiā ___ xuéxiào hěn jìn.","payload":{"options":[{"order":0,"content":"A. 从 (cóng)","isCorrect":false},{"order":1,"content":"B. 往 (wǎng)","isCorrect":false},{"order":2,"content":"C. 给 (gěi)","isCorrect":false},{"order":3,"content":"D. 离 (lí)","isCorrect":true}]},"question_order":12,"points":1},
  {"id":"hsk2revq013","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. ___外面下雨，___我们不出去了。\n___ wàimiàn xià yǔ, ___ wǒmen bù chūqu le.","payload":{"options":[{"order":0,"content":"A. 因为……所以…… (yīnwèi……suǒyǐ……)","isCorrect":true},{"order":1,"content":"B. 虽然……但是…… (suīrán……dànshì……)","isCorrect":false},{"order":2,"content":"C. 一……就…… (yī……jiù……)","isCorrect":false},{"order":3,"content":"D. 还是……吧 (háishi……ba)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk2revq014","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. ___他很累，___他还在学习。\n___ tā hěn lèi, ___ tā hái zài xuéxí.","payload":{"options":[{"order":0,"content":"A. 因为……所以……","isCorrect":false},{"order":1,"content":"B. 虽然……但是……","isCorrect":true},{"order":2,"content":"C. 一……就……","isCorrect":false},{"order":3,"content":"D. 还是……吧","isCorrect":false}]},"question_order":14,"points":1},
  {"id":"hsk2revq015","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 他___回家___看电视。\nTā ___ huí jiā ___ kàn diànshì.","payload":{"options":[{"order":0,"content":"A. 因为……所以……","isCorrect":false},{"order":1,"content":"B. 虽然……但是……","isCorrect":false},{"order":2,"content":"C. 一……就……","isCorrect":true},{"order":3,"content":"D. 还是……吧","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk2revq016","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 火车___开了，我们快走吧！\nHuǒchē ___ kāi le, wǒmen kuài zǒu ba!","payload":{"options":[{"order":0,"content":"A. 已经 (yǐjīng)","isCorrect":false},{"order":1,"content":"B. 经常 (jīngcháng)","isCorrect":false},{"order":2,"content":"C. 有时 (yǒushí)","isCorrect":false},{"order":3,"content":"D. 快要 (kuàiyào)","isCorrect":true}]},"question_order":16,"points":1},
  {"id":"hsk2revq017","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 我___吃完饭了，不想再吃了。\nWǒ ___ chīwán fàn le, bù xiǎng zài chī le.","payload":{"options":[{"order":0,"content":"A. 已经 (yǐjīng)","isCorrect":true},{"order":1,"content":"B. 快要 (kuàiyào)","isCorrect":false},{"order":2,"content":"C. 就要 (jiùyào)","isCorrect":false},{"order":3,"content":"D. 经常 (jīngcháng)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk2revq018","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. 老师说的话你听___了吗？\nLǎoshī shuō de huà nǐ tīng ___ le ma?","payload":{"options":[{"order":0,"content":"A. 开 (kāi)","isCorrect":false},{"order":1,"content":"B. 懂 (dǒng)","isCorrect":true},{"order":2,"content":"C. 出 (chū)","isCorrect":false},{"order":3,"content":"D. 进 (jìn)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk2revq019","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 这些题我做___了，你看看吧。\nZhèxiē tí wǒ zuò ___ le, nǐ kànkan ba.","payload":{"options":[{"order":0,"content":"A. 去 (qù)","isCorrect":false},{"order":1,"content":"B. 开 (kāi)","isCorrect":false},{"order":2,"content":"C. 完 (wán)","isCorrect":true},{"order":3,"content":"D. 来 (lái)","isCorrect":false}]},"question_order":19,"points":1},
  {"id":"hsk2revq020","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 妈妈___我早点儿回家。\nMāma ___ wǒ zǎo diǎnr huí jiā.","payload":{"options":[{"order":0,"content":"A. 让 (ràng)","isCorrect":true},{"order":1,"content":"B. 从 (cóng)","isCorrect":false},{"order":2,"content":"C. 往 (wǎng)","isCorrect":false},{"order":3,"content":"D. 离 (lí)","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk2revq021","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 21. 我是坐公交车来___。\nWǒ shì zuò gōngjiāochē lái ___.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 过 (guo)","isCorrect":false},{"order":2,"content":"C. 着 (zhe)","isCorrect":false},{"order":3,"content":"D. 的 (de)","isCorrect":true}]},"question_order":21,"points":1},
  {"id":"hsk2revq022","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 22. 你喝咖啡___喝奶茶？\nNǐ hē kāfēi ___ hē nǎichá?","payload":{"options":[{"order":0,"content":"A. 但是 (dànshì)","isCorrect":false},{"order":1,"content":"B. 所以 (suǒyǐ)","isCorrect":false},{"order":2,"content":"C. 还是 (háishi)","isCorrect":true},{"order":3,"content":"D. 因为 (yīnwèi)","isCorrect":false}]},"question_order":22,"points":1},
  {"id":"hsk2revq023","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 23. 我去___北京，北京很漂亮。\nWǒ qù ___ Běijīng, Běijīng hěn piàoliang.","payload":{"options":[{"order":0,"content":"A. 着 (zhe)","isCorrect":false},{"order":1,"content":"B. 过 (guo)","isCorrect":true},{"order":2,"content":"C. 地 (de)","isCorrect":false},{"order":3,"content":"D. 得 (de)","isCorrect":false}]},"question_order":23,"points":1},
  {"id":"hsk2revq024","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 24. 门开___呢，你进来吧。\nMén kāi ___ ne, nǐ jìnlai ba.","payload":{"options":[{"order":0,"content":"A. 过 (guo)","isCorrect":false},{"order":1,"content":"B. 得 (de)","isCorrect":false},{"order":2,"content":"C. 地 (de)","isCorrect":false},{"order":3,"content":"D. 着 (zhe)","isCorrect":true}]},"question_order":24,"points":1},
  {"id":"hsk2revq025","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 25. 我们班他个子___高。\nWǒmen bān tā gèzi ___ gāo.","payload":{"options":[{"order":0,"content":"A. 一起 (yìqǐ)","isCorrect":false},{"order":1,"content":"B. 已经 (yǐjīng)","isCorrect":false},{"order":2,"content":"C. 最 (zuì)","isCorrect":true},{"order":3,"content":"D. 从小 (cóngxiǎo)","isCorrect":false}]},"question_order":25,"points":1},
  {"id":"hsk2revq026","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 26. 这本书很有意思，你___看。\nZhè běn shū hěn yǒu yìsi, nǐ ___ kàn.","payload":{"options":[{"order":0,"content":"A. 看 (kàn)","isCorrect":true},{"order":1,"content":"B. 着 (zhe)","isCorrect":false},{"order":2,"content":"C. 过 (guo)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":26,"points":1},
  {"id":"hsk2revq027","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 27. 王老师___我们汉语。\nWáng lǎoshī ___ wǒmen Hànyǔ.","payload":{"options":[{"order":0,"content":"A. 说 (shuō)","isCorrect":false},{"order":1,"content":"B. 学 (xué)","isCorrect":false},{"order":2,"content":"C. 读 (dú)","isCorrect":false},{"order":3,"content":"D. 教 (jiāo)","isCorrect":true}]},"question_order":27,"points":1},
  {"id":"hsk2revq028","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 28. 我们等了他半个___。\nWǒmen děngle tā bàn ge ___.","payload":{"options":[{"order":0,"content":"A. 点 (diǎn)","isCorrect":false},{"order":1,"content":"B. 时 (shí)","isCorrect":false},{"order":2,"content":"C. 次 (cì)","isCorrect":false},{"order":3,"content":"D. 小时 (xiǎoshí)","isCorrect":true}]},"question_order":28,"points":1},
  {"id":"hsk2revq029","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 29. 我去过两___北京。\nWǒ qùguo liǎng ___ Běijīng.","payload":{"options":[{"order":0,"content":"A. 次 (cì)","isCorrect":true},{"order":1,"content":"B. 个 (ge)","isCorrect":false},{"order":2,"content":"C. 本 (běn)","isCorrect":false},{"order":3,"content":"D. 条 (tiáo)","isCorrect":false}]},"question_order":29,"points":1},
  {"id":"hsk2revq030","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 30. 桌子上放___很多书。\nZhuōzi shang fàng ___ hěn duō shū.","payload":{"options":[{"order":0,"content":"A. 过 (guo)","isCorrect":false},{"order":1,"content":"B. 地 (de)","isCorrect":false},{"order":2,"content":"C. 着 (zhe)","isCorrect":true},{"order":3,"content":"D. 得 (de)","isCorrect":false}]},"question_order":30,"points":1},
  {"id":"hsk2revq031","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 31. 他从楼上走___了。\nTā cóng lóu shang zǒu ___ le.","payload":{"options":[{"order":0,"content":"A. 下来 (xiàlai)","isCorrect":true},{"order":1,"content":"B. 上去 (shàngqu)","isCorrect":false},{"order":2,"content":"C. 进去 (jìnqu)","isCorrect":false},{"order":3,"content":"D. 出门 (chūmén)","isCorrect":false}]},"question_order":31,"points":1},
  {"id":"hsk2revq032","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 32. 我没有哥哥___高。\nWǒ méiyǒu gēge ___ gāo.","payload":{"options":[{"order":0,"content":"A. 很 (hěn)","isCorrect":false},{"order":1,"content":"B. 那么 (nàme)","isCorrect":true},{"order":2,"content":"C. 最 (zuì)","isCorrect":false},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":32,"points":1},
  {"id":"hsk2revq033","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 33. 商场里有衣服、裤子、书包___。\nShāngchǎng li yǒu yīfu, kùzi, shūbāo ___.","payload":{"options":[{"order":0,"content":"A. 的 (de)","isCorrect":false},{"order":1,"content":"B. 什么的 (shénmede)","isCorrect":true},{"order":2,"content":"C. 地 (de)","isCorrect":false},{"order":3,"content":"D. 了 (le)","isCorrect":false}]},"question_order":33,"points":1},
  {"id":"hsk2revq034","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 34. A: 对不起，我来晚了。(Duìbuqǐ, wǒ lái wǎn le.)\nB: ____。","payload":{"options":[{"order":0,"content":"A. 不客气 (bú kèqi)","isCorrect":false},{"order":1,"content":"B. 没意思 (méi yìsi)","isCorrect":false},{"order":2,"content":"C. 不好意思 (bù hǎoyìsi)","isCorrect":false},{"order":3,"content":"D. 没关系 (méi guānxi)","isCorrect":true}]},"question_order":34,"points":1},
  {"id":"hsk2revq035","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 35. 今天是我的生日，奶奶送了我一个书包。书包是红色的，我很喜欢。\n(Jīntiān shì wǒ de shēngrì, nǎinai sòngle wǒ yí ge shūbāo. Shūbāo shì hóngsè de, wǒ hěn xǐhuan.)\n★ 书包是谁送的？(Shūbāo shì shéi sòng de?)","payload":{"options":[{"order":0,"content":"A. 爷爷 (yéye)","isCorrect":false},{"order":1,"content":"B. 奶奶 (nǎinai)","isCorrect":true},{"order":2,"content":"C. 妈妈 (māma)","isCorrect":false}]},"question_order":35,"points":1},
  {"id":"hsk2revq036","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 36. 我家离学校很远，我每天坐地铁去学校，要一个多小时。\n(Wǒ jiā lí xuéxiào hěn yuǎn, wǒ měi tiān zuò dìtiě qù xuéxiào, yào yí ge duō xiǎoshí.)\n★ 他怎么去学校？(Tā zěnme qù xuéxiào?)","payload":{"options":[{"order":0,"content":"A. 打车 (dǎchē)","isCorrect":false},{"order":1,"content":"B. 坐地铁 (zuò dìtiě)","isCorrect":true},{"order":2,"content":"C. 走路 (zǒulù)","isCorrect":false}]},"question_order":36,"points":1},
  {"id":"hsk2revq037","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 37. 小王从小就喜欢运动，篮球、足球、游泳什么的，他都会。他最喜欢的是踢足球。\n(Xiǎo Wáng cóngxiǎo jiù xǐhuan yùndòng, lánqiú, zúqiú, yóuyǒng shénmede, tā dōu huì. Tā zuì xǐhuan de shì tī zúqiú.)\n★ 小王最喜欢什么？(Xiǎo Wáng zuì xǐhuan shénme?)","payload":{"options":[{"order":0,"content":"A. 打篮球 (dǎ lánqiú)","isCorrect":false},{"order":1,"content":"B. 游泳 (yóuyǒng)","isCorrect":false},{"order":2,"content":"C. 踢足球 (tī zúqiú)","isCorrect":true}]},"question_order":37,"points":1},
  {"id":"hsk2revq038","section_id":"hsk2revs01","question_type":"SINGLE_CHOICE","prompt":"Câu 38. 快要考试了，同学们都在教室里看书、做题。\n(Kuàiyào kǎoshì le, tóngxuémen dōu zài jiàoshì li kàn shū, zuò tí.)\n★ 他们在做什么？(Tāmen zài zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 上网 (shàngwǎng)","isCorrect":false},{"order":1,"content":"B. 跳舞 (tiàowǔ)","isCorrect":false},{"order":2,"content":"C. 准备考试 (zhǔnbèi kǎoshì)","isCorrect":true}]},"question_order":38,"points":1},
  {"id":"hsk2revq039","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 39. Sắp xếp thành câu: 我 (wǒ) / 高 (gāo) / 比 (bǐ) / 他 (tā)","payload":{"orderedTokens":["我","比","他","高"]},"question_order":1,"points":1},
  {"id":"hsk2revq040","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 40. Sắp xếp thành câu: 远 (yuǎn) / 我家 (wǒ jiā) / 离 (lí) / 很 (hěn) / 机场 (jīchǎng)","payload":{"orderedTokens":["我家","离","机场","很","远"]},"question_order":2,"points":1},
  {"id":"hsk2revq041","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 41. Sắp xếp thành câu: 得 (de) / 跑 (pǎo) / 他 (tā) / 快 (kuài) / 很 (hěn)","payload":{"orderedTokens":["他","跑","得","很","快"]},"question_order":3,"points":1},
  {"id":"hsk2revq042","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 42. Sắp xếp thành câu: 汉语 (Hànyǔ) / 得 (de) / 她 (tā) / 很好 (hěn hǎo) / 说 (shuō)","payload":{"orderedTokens":["她","汉语","说","得","很好"]},"question_order":4,"points":1},
  {"id":"hsk2revq043","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 43. Sắp xếp thành câu: 完 (wán) / 我 (wǒ) / 了 (le) / 题 (tí) / 做 (zuò)","payload":{"orderedTokens":["我","做","完","了","题"],"acceptedAnswers":["我做完题了"]},"question_order":5,"points":1},
  {"id":"hsk2revq044","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 44. Sắp xếp thành câu: 懂 (dǒng) / 吗 (ma) / 你 (nǐ) / 了 (le) / 看 (kàn)","payload":{"orderedTokens":["你","看","懂","了","吗"]},"question_order":6,"points":1},
  {"id":"hsk2revq045","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 45. Sắp xếp thành câu: 着 (zhe) / 门口 (ménkǒu) / 站 (zhàn) / 一个人 (yí ge rén)","payload":{"orderedTokens":["门口","站","着","一个人"]},"question_order":7,"points":1},
  {"id":"hsk2revq046","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 46. Sắp xếp thành câu: 过 (guo) / 北京烤鸭 (Běijīng Kǎoyā) / 吃 (chī) / 你 (nǐ) / 吗 (ma)","payload":{"orderedTokens":["你","吃","过","北京烤鸭","吗"]},"question_order":8,"points":1},
  {"id":"hsk2revq047","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 47. Sắp xếp thành câu: 学 (xué) / 汉语 (Hànyǔ) / 我 (wǒ) / 了 (le) / 一年 (yì nián)","payload":{"orderedTokens":["我","学","汉语","一年","了"],"acceptedAnswers":["我学了一年汉语"]},"question_order":9,"points":1},
  {"id":"hsk2revq048","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 48. Sắp xếp thành câu: 让 (ràng) / 妈妈 (māma) / 我 (wǒ) / 买 (mǎi) / 去 (qù) / 水果 (shuǐguǒ)","payload":{"orderedTokens":["妈妈","让","我","去","买","水果"]},"question_order":10,"points":1},
  {"id":"hsk2revq049","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 49. Sắp xếp thành câu: 坐 (zuò) / 是 (shì) / 的 (de) / 地铁 (dìtiě) / 来 (lái) / 我 (wǒ)","payload":{"orderedTokens":["我","是","坐","地铁","来","的"]},"question_order":11,"points":1},
  {"id":"hsk2revq050","section_id":"hsk2revs02","question_type":"ORDERING","prompt":"Câu 50. Sắp xếp thành câu: 快要 (kuàiyào) / 了 (le) / 开学 (kāixué) / 我们 (wǒmen)","payload":{"orderedTokens":["我们","快要","开学","了"]},"question_order":12,"points":1},
  {"id":"hsk2revq051","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 51. 医生让我多休息，别去上班。\n(Yīshēng ràng wǒ duō xiūxi, bié qù shàngbān.)","payload":{"answerKey":"Bác sĩ bảo tôi nghỉ ngơi nhiều, đừng đi làm."},"question_order":1,"points":1},
  {"id":"hsk2revq052","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 52. 你是什么时候来北京的？\n(Nǐ shì shénme shíhou lái Běijīng de?)","payload":{"answerKey":"Bạn đến Bắc Kinh khi nào?"},"question_order":2,"points":1},
  {"id":"hsk2revq053","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 53. 这条裤子比那条贵一百块钱。\n(Zhè tiáo kùzi bǐ nà tiáo guì yìbǎi kuài qián.)","payload":{"answerKey":"Chiếc quần này đắt hơn chiếc kia 100 tệ."},"question_order":3,"points":1},
  {"id":"hsk2revq054","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 54. 下个星期我和朋友一起去西安旅游。\n(Xià ge xīngqī wǒ hé péngyou yìqǐ qù Xī'ān lǚyóu.)","payload":{"answerKey":"Tuần sau tôi và bạn cùng đi Tây An du lịch."},"question_order":4,"points":1},
  {"id":"hsk2revq055","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 55. 他虽然身体不太好，但是每天都去跑步。\n(Tā suīrán shēntǐ bú tài hǎo, dànshì měi tiān dōu qù pǎobù.)","payload":{"answerKey":"Tuy sức khỏe anh ấy không tốt lắm, nhưng ngày nào cũng đi chạy bộ."},"question_order":5,"points":1},
  {"id":"hsk2revq056","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 56. 从这儿往左走，就是药店。\n(Cóng zhèr wǎng zuǒ zǒu, jiù shì yàodiàn.)","payload":{"answerKey":"Từ đây đi về bên trái là đến hiệu thuốc."},"question_order":6,"points":1},
  {"id":"hsk2revq057","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 57. 你想喝奶茶还是咖啡？\n(Nǐ xiǎng hē nǎichá háishi kāfēi?)","payload":{"answerKey":"Bạn muốn uống trà sữa hay cà phê?"},"question_order":7,"points":1},
  {"id":"hsk2revq058","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 58. 桌子上放着很多书和本子。\n(Zhuōzi shang fàngzhe hěn duō shū hé běnzi.)","payload":{"answerKey":"Trên bàn có (đặt) rất nhiều sách và vở."},"question_order":8,"points":1},
  {"id":"hsk2revq059","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 59. 老师说得太快了，我没听懂。\n(Lǎoshī shuō de tài kuài le, wǒ méi tīngdǒng.)","payload":{"answerKey":"Thầy giáo nói nhanh quá, tôi nghe không hiểu."},"question_order":9,"points":1},
  {"id":"hsk2revq060","section_id":"hsk2revs03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 60. 爷爷从小就喜欢画画儿，他画得很好。\n(Yéye cóngxiǎo jiù xǐhuan huà huàr, tā huà de hěn hǎo.)","payload":{"answerKey":"Ông nội thích vẽ tranh từ nhỏ, ông vẽ rất đẹp."},"question_order":10,"points":1},
  {"id":"hsk2revq061","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 61. Tôi đã học tiếng Trung được một năm rồi.","payload":{"answerKey":"我学了一年汉语了。","acceptedAnswers":["我学了一年汉语。","我学汉语一年了。"]},"question_order":1,"points":1},
  {"id":"hsk2revq062","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 62. Hôm nay lạnh hơn hôm qua một chút.","payload":{"answerKey":"今天比昨天冷一点儿。"},"question_order":2,"points":1},
  {"id":"hsk2revq063","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 63. Tôi chưa từng đến Bắc Kinh.","payload":{"answerKey":"我没去过北京。"},"question_order":3,"points":1},
  {"id":"hsk2revq064","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 64. Cuốn sách này bạn đọc xong chưa?","payload":{"answerKey":"这本书你看完了吗？"},"question_order":4,"points":1},
  {"id":"hsk2revq065","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 65. Tàu hỏa sắp chạy rồi, chúng ta đi nhanh thôi!","payload":{"answerKey":"火车快要开了，我们快走吧！"},"question_order":5,"points":1},
  {"id":"hsk2revq066","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 66. Nhà tôi cách ga tàu điện ngầm rất gần.","payload":{"answerKey":"我家离地铁站很近。"},"question_order":6,"points":1},
  {"id":"hsk2revq067","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 67. Anh ấy bơi rất nhanh.","payload":{"answerKey":"他游泳游得很快。","acceptedAnswers":["他游得很快。"]},"question_order":7,"points":1},
  {"id":"hsk2revq068","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 68. Đừng xem tivi nữa, mau đi ngủ đi!","payload":{"answerKey":"别看电视了，快去睡觉吧！"},"question_order":8,"points":1},
  {"id":"hsk2revq069","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 69. Tuy hôm nay trời âm u, nhưng không lạnh.","payload":{"answerKey":"虽然今天是阴天，但是不冷。"},"question_order":9,"points":1},
  {"id":"hsk2revq070","section_id":"hsk2revs04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 70. Cô giáo dạy chúng tôi tiếng Trung.","payload":{"answerKey":"老师教我们汉语。"},"question_order":10,"points":1},
  {"id":"hsk2revq071","section_id":"hsk2revs05","question_type":"TRUE_FALSE","prompt":"Câu 71. 安妮是坐地铁去学校的。\nĀnnī shì zuò dìtiě qù xuéxiào de.","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":1,"points":1},
  {"id":"hsk2revq072","section_id":"hsk2revs05","question_type":"TRUE_FALSE","prompt":"Câu 72. 安妮的老师经常帮他们。\nĀnnī de lǎoshī jīngcháng bāng tāmen.","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk2revq073","section_id":"hsk2revs05","question_type":"TRUE_FALSE","prompt":"Câu 73. 安妮是去年来北京的。\nĀnnī shì qùnián lái Běijīng de.","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk2revq074","section_id":"hsk2revs05","question_type":"SINGLE_CHOICE","prompt":"Câu 74. 安妮从住的地方到学校要多长时间？(Ānnī cóng zhù de dìfang dào xuéxiào yào duō cháng shíjiān?)","payload":{"options":[{"order":0,"content":"A. 十分钟 (shí fēnzhōng)","isCorrect":false},{"order":1,"content":"B. 二十分钟 (èrshí fēnzhōng)","isCorrect":true},{"order":2,"content":"C. 一个小时 (yí ge xiǎoshí)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk2revq075","section_id":"hsk2revs05","question_type":"SINGLE_CHOICE","prompt":"Câu 75. 第一个月，安妮为什么很多都没听懂？(Dì yī ge yuè, Ānnī wèi shénme hěn duō dōu méi tīngdǒng?)","payload":{"options":[{"order":0,"content":"A. 老师说得太快 (lǎoshī shuō de tài kuài)","isCorrect":true},{"order":1,"content":"B. 学校太远 (xuéxiào tài yuǎn)","isCorrect":false},{"order":2,"content":"C. 同学不好 (tóngxué bù hǎo)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk2revq076","section_id":"hsk2revs05","question_type":"SINGLE_CHOICE","prompt":"Câu 76. 安妮希望以后做什么？(Ānnī xīwàng yǐhòu zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 去中国很多地方旅游 (qù Zhōngguó hěn duō dìfang lǚyóu)","isCorrect":true},{"order":1,"content":"B. 回家休息 (huí jiā xiūxi)","isCorrect":false},{"order":2,"content":"C. 在学校教汉语 (zài xuéxiào jiāo Hànyǔ)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk2revq077","section_id":"hsk2revs05","question_type":"TRUE_FALSE","prompt":"Câu 77. 他们是坐飞机去西安的。\nTāmen shì zuò fēijī qù Xī'ān de.","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":7,"points":1},
  {"id":"hsk2revq078","section_id":"hsk2revs05","question_type":"TRUE_FALSE","prompt":"Câu 78. 那天天气很好。\nNà tiān tiānqì hěn hǎo.","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk2revq079","section_id":"hsk2revs05","question_type":"TRUE_FALSE","prompt":"Câu 79. 酒店离火车站很远。\nJiǔdiàn lí huǒchēzhàn hěn yuǎn.","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":9,"points":1},
  {"id":"hsk2revq080","section_id":"hsk2revs05","question_type":"SINGLE_CHOICE","prompt":"Câu 80. 他们在路上坐了多长时间？(Tāmen zài lùshang zuòle duō cháng shíjiān?)","payload":{"options":[{"order":0,"content":"A. 两个小时 (liǎng ge xiǎoshí)","isCorrect":false},{"order":1,"content":"B. 五个多小时 (wǔ ge duō xiǎoshí)","isCorrect":true},{"order":2,"content":"C. 一天 (yì tiān)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk2revq081","section_id":"hsk2revs05","question_type":"SINGLE_CHOICE","prompt":"Câu 81. 他们晚上住在哪儿？(Tāmen wǎnshang zhù zài nǎr?)","payload":{"options":[{"order":0,"content":"A. 朋友家 (péngyou jiā)","isCorrect":false},{"order":1,"content":"B. 酒店 (jiǔdiàn)","isCorrect":true},{"order":2,"content":"C. 学校 (xuéxiào)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk2revq082","section_id":"hsk2revs05","question_type":"SINGLE_CHOICE","prompt":"Câu 82. 他们玩儿得怎么样？(Tāmen wánr de zěnmeyàng?)","payload":{"options":[{"order":0,"content":"A. 很快乐 (hěn kuàilè)","isCorrect":true},{"order":1,"content":"B. 不太好 (bú tài hǎo)","isCorrect":false},{"order":2,"content":"C. 没意思 (méi yìsi)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk2revq083","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 83. Wǒ de shǒubiǎo ( huài ) le.\n我的手表（..........）了。","payload":{"answerKey":"坏","pinyinHint":"huài"},"question_order":1,"points":1},
  {"id":"hsk2revq084","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 84. Nǐ kěyǐ zài ( wǎng ) shang mǎi jīpiào.\n你可以在（..........）上买机票。","payload":{"answerKey":"网","pinyinHint":"wǎng"},"question_order":2,"points":1},
  {"id":"hsk2revq085","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 85. Wǒ bù hǎo ( yì ) si ràng péngyou bāngmáng.\n我不好（..........）思让朋友帮忙。","payload":{"answerKey":"意","pinyinHint":"yì"},"question_order":3,"points":1},
  {"id":"hsk2revq086","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 86. Kāi ( xué ) yǐhòu jiù yào kǎoshì le.\n开（..........）以后就要考试了。","payload":{"answerKey":"学","pinyinHint":"xué"},"question_order":4,"points":1},
  {"id":"hsk2revq087","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 87. Érzi, ( xǐ ) wán shǒu zài chī píngguǒ ba.\n儿子，（..........）完手再吃苹果吧。","payload":{"answerKey":"洗","pinyinHint":"xǐ"},"question_order":5,"points":1},
  {"id":"hsk2revq088","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 88. Tā de gèzi hěn ( gāo ).\n他的个子很（..........）。","payload":{"answerKey":"高","pinyinHint":"gāo"},"question_order":6,"points":1},
  {"id":"hsk2revq089","section_id":"hsk2revs06","question_type":"PINYIN_FILL","prompt":"Câu 89. Xiǎo Xuě, shēngrì kuài ( lè )!\n小雪，生日快（..........）！","payload":{"answerKey":"乐","pinyinHint":"lè"},"question_order":7,"points":1},
  {"id":"hsk2revq090","section_id":"hsk2revs07","question_type":"ESSAY","prompt":"Câu 90. Viết một đoạn văn khoảng 60–80 chữ Hán giới thiệu việc học tiếng Trung của bạn (học ở đâu, học bao lâu, thầy cô và bạn học thế nào, bạn thấy việc học thế nào).\nGợi ý dùng các từ và cấu trúc: 学了……了、离、因为……所以……、虽然……但是……、……得……、比、希望","payload":{"rubric":"Chấm theo thang 10 điểm: nội dung đủ ý (3 điểm); dùng đúng ít nhất 3 cấu trúc gợi ý (4 điểm); chữ Hán viết đúng (3 điểm). Mỗi lỗi ngữ pháp hoặc chữ sai trừ 0,5 điểm.\n\nBài viết mẫu trong tài liệu (79 chữ): 我是越南人，我学了一年汉语了。我们学校离我家不远，我每天走路去学校。我们的老师很好，她说汉语说得很慢，所以我们都能听懂。虽然学汉语有点儿累，但是我很喜欢。我希望以后能去中国旅游。"},"question_order":1,"points":10}
]$questions$::jsonb) AS question(
  id TEXT,
  section_id TEXT,
  question_type TEXT,
  prompt TEXT,
  payload JSONB,
  question_order INTEGER,
  points DOUBLE PRECISION
);

DO $verify$
BEGIN
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk2comprehensiveassessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 2 comprehensive seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk2comprehensiveassessment20261218'
  ) <> 90 THEN
    RAISE EXCEPTION 'HSK 2 comprehensive seed did not create all 90 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk2revs01', 38),
      ('hsk2revs02', 12),
      ('hsk2revs03', 10),
      ('hsk2revs04', 10),
      ('hsk2revs05', 12),
      ('hsk2revs06', 7),
      ('hsk2revs07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 2 comprehensive seed has an unexpected question distribution';
  END IF;
END
$verify$;
