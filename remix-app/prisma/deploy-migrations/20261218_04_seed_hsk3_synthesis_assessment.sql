DO $seed$
DECLARE
  v_course_id TEXT;
  v_course_count INTEGER;
  v_order INTEGER;
BEGIN
  SELECT COUNT(*)::INTEGER, MIN("id")
  INTO v_course_count, v_course_id
  FROM "Course"
  WHERE "code" = 'HSK3-3.0';

  IF v_course_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one HSK3-3.0 course, found %', v_course_count;
  END IF;

  IF EXISTS (
    SELECT 1
    FROM "CourseAssessment"
    WHERE "id" = 'hsk3synthesisassessment20261218'
       OR ("courseId" = v_course_id AND "title" = 'Đề ôn tập HSK 3 (3.0) – Tổng hợp bài 1–18')
  ) THEN
    RAISE EXCEPTION 'HSK 3 synthesis assessment already exists; refusing to duplicate it';
  END IF;

  LOCK TABLE "Lesson", "CourseReviewSet", "CourseAssessment" IN SHARE ROW EXCLUSIVE MODE;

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
    'hsk3synthesisassessment20261218',
    v_course_id,
    NULL,
    'Đề ôn tập HSK 3 (3.0) – Tổng hợp bài 1–18',
    $description$90 câu · 120 phút. Tổng hợp từ vựng và ngữ pháp trong 18 bài Giáo trình New HSK 3 (新 HSK 教程 3) cùng từ vựng HSK 1–2. Không sử dụng từ vượt khung được đánh dấu ★ trong sách.$description$,
    'PUBLISHED',
    v_order,
    '{"audio":{"maxReplays":0,"autoPlayFirst":false},"result":{"mode":"IMMEDIATE","showScore":true,"showExplanation":true,"showCorrectAnswers":true},"timing":{"durationMinutes":120,"warnBeforeMinutes":5,"autoSubmitOnExpire":true},"general":{"intro":"","passScore":50,"showQuestionNumbers":true},"scoring":{"defaultPoints":1,"negativeMarking":0,"partialCreditMultiChoice":false},"attempts":{"keepScore":"best","maxAttempts":1,"cooldownMinutes":0},"security":{"blockCopy":false,"warnOnTabBlur":false,"singleSessionOnly":false},"navigation":{"mode":"free","allowBack":true,"allowSkip":true,"showProgress":true},"randomization":{"pickCount":0,"shuffleOptions":false,"shuffleQuestions":false,"shufflePerSection":true}}'::jsonb,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
  );
END
$seed$;

INSERT INTO "CourseAssessmentSection" ("id", "assessmentId", "title", "description", "stimulus", "order") VALUES
  ('hsk3syns01', 'hsk3synthesisassessment20261218', 'Phần 1: Trắc nghiệm khách quan', 'Câu 1–38 · Chọn một đáp án đúng nhất.', NULL, 1),
  ('hsk3syns02', 'hsk3synthesisassessment20261218', 'Phần 2: Sắp xếp câu', 'Câu 39–50 · Sắp xếp các từ/cụm từ thành câu hoàn chỉnh.', NULL, 2),
  ('hsk3syns03', 'hsk3synthesisassessment20261218', 'Phần 3: Dịch câu từ Trung sang Việt', 'Câu 51–60 · Đáp án tham khảo; giáo viên chấm.', NULL, 3),
  ('hsk3syns04', 'hsk3synthesisassessment20261218', 'Phần 4: Dịch câu từ Việt sang Trung', 'Câu 61–70 · Đáp án tham khảo; giáo viên chấm.', NULL, 4),
  ('hsk3syns05', 'hsk3synthesisassessment20261218', 'Phần 5: Đọc hiểu đoạn văn', 'Câu 71–82 · Hai đoạn đọc, gồm câu đúng/sai và trắc nghiệm.', $stimulus$Đoạn 1
我叫白家月，是法国人。去年我来北京学习汉语。刚来的时候，我不习惯这里的生活：北京的冬天比法国冷多了，而且我听不懂别人说的话。后来，我的中国朋友李文常常帮助我，我的汉语越来越好了。现在我住在一个小区里，这个小区挺安静的，旁边有超市和银行，生活很方便。除了学习汉语以外，我还参加了学校的羽毛球比赛，得了第三名。为了了解中国文化，我打算明年去南京和西安看看。

Pinyin:
Wǒ jiào Bái Jiāyuè, shì Fǎguó rén. Qùnián wǒ lái Běijīng xuéxí Hànyǔ. Gāng lái de shíhou, wǒ bù xíguàn zhèlǐ de shēnghuó: Běijīng de dōngtiān bǐ Fǎguó lěng duō le, érqiě wǒ tīng bu dǒng biérén shuō de huà. Hòulái, wǒ de Zhōngguó péngyou Lǐ Wén chángcháng bāngzhù wǒ, wǒ de Hànyǔ yuè lái yuè hǎo le. Xiànzài wǒ zhù zài yí ge xiǎoqū li, zhège xiǎoqū tǐng ānjìng de, pángbiān yǒu chāoshì hé yínháng, shēnghuó hěn fāngbiàn. Chúle xuéxí Hànyǔ yǐwài, wǒ hái cānjiāle xuéxiào de yǔmáoqiú bǐsài, déle dì-sān míng. Wèile liǎojiě Zhōngguó wénhuà, wǒ dǎsuàn míngnián qù Nánjīng hé Xī'ān kànkan.

Đoạn 2
上个周末是我的生日，我请了几个好朋友来我家做客。我们先一起去超市买东西，然后回家做饭。我做了鱼和鸡，朋友们一边吃一边说：“太好吃了！”吃完饭，我们一起看了一个关于大熊猫的节目。大熊猫又可爱又聪明，大家都很喜欢。晚上九点左右，朋友们才离开。他们送给我一个很漂亮的相机，说只要我多拍照，就能记住生活中快乐的事情。这个生日我过得特别开心。

Pinyin:
Shàng ge zhōumò shì wǒ de shēngrì, wǒ qǐngle jǐ ge hǎo péngyou lái wǒ jiā zuòkè. Wǒmen xiān yìqǐ qù chāoshì mǎi dōngxi, ránhòu huí jiā zuò fàn. Wǒ zuòle yú hé jī, péngyoumen yìbiān chī yìbiān shuō: “Tài hǎochī le!” Chīwán fàn, wǒmen yìqǐ kànle yí ge guānyú dàxióngmāo de jiémù. Dàxióngmāo yòu kě'ài yòu cōngming, dàjiā dōu hěn xǐhuan. Wǎnshang jiǔ diǎn zuǒyòu, péngyoumen cái líkāi. Tāmen sòng gěi wǒ yí ge hěn piàoliang de xiàngjī, shuō zhǐyào wǒ duō pāizhào, jiù néng jìzhu shēnghuó zhōng kuàilè de shìqing. Zhège shēngrì wǒ guò de tèbié kāixīn.$stimulus$, 5),
  ('hsk3syns06', 'hsk3synthesisassessment20261218', 'Phần 6: Điền chữ Hán theo phiên âm', 'Câu 83–89 · Điền chữ Hán còn thiếu theo pinyin.', NULL, 6),
  ('hsk3syns07', 'hsk3synthesisassessment20261218', 'Phần 7: Viết đoạn văn', 'Câu 90 · Bài viết được giáo viên chấm theo rubric 10 điểm.', NULL, 7);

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
  {"id":"hsk3synq001","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 1. Phiên âm đúng của từ “照顾” là:","payload":{"options":[{"order":0,"content":"A. zhāogù","isCorrect":false},{"order":1,"content":"B. zhàogu","isCorrect":false},{"order":2,"content":"C. zhàogù","isCorrect":true},{"order":3,"content":"D. zhàokù","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk3synq002","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 2. Phiên âm đúng của từ “认为” là:","payload":{"options":[{"order":0,"content":"A. rènwéi","isCorrect":true},{"order":1,"content":"B. rènwèi","isCorrect":false},{"order":2,"content":"C. rěnwéi","isCorrect":false},{"order":3,"content":"D. rènwēi","isCorrect":false}]},"question_order":2,"points":1},
  {"id":"hsk3synq003","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 3. Nghĩa của từ “环境” (huánjìng) là:","payload":{"options":[{"order":0,"content":"A. Công việc","isCorrect":false},{"order":1,"content":"B. Văn hóa","isCorrect":false},{"order":2,"content":"C. Lịch sử","isCorrect":false},{"order":3,"content":"D. Môi trường","isCorrect":true}]},"question_order":3,"points":1},
  {"id":"hsk3synq004","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 4. Nghĩa của từ “担心” (dānxīn) là:","payload":{"options":[{"order":0,"content":"A. Yên tâm","isCorrect":false},{"order":1,"content":"B. Lo lắng","isCorrect":true},{"order":2,"content":"C. Quan tâm","isCorrect":false},{"order":3,"content":"D. Tức giận","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk3synq005","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 5. Từ nào có nghĩa là “hàng xóm”?","payload":{"options":[{"order":0,"content":"A. 客人 (kèrén)","isCorrect":false},{"order":1,"content":"B. 邻居 (línjū)","isCorrect":true},{"order":2,"content":"C. 同事 (tóngshì)","isCorrect":false},{"order":3,"content":"D. 叔叔 (shūshu)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk3synq006","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 6. Từ nào có nghĩa là “thói quen”?","payload":{"options":[{"order":0,"content":"A. 兴趣 (xìngqù)","isCorrect":false},{"order":1,"content":"B. 要求 (yāoqiú)","isCorrect":false},{"order":2,"content":"C. 机会 (jīhuì)","isCorrect":false},{"order":3,"content":"D. 习惯 (xíguàn)","isCorrect":true}]},"question_order":6,"points":1},
  {"id":"hsk3synq007","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 7. Từ trái nghĩa với “干净” (gānjìng) là:","payload":{"options":[{"order":0,"content":"A. 脏 (zāng)","isCorrect":true},{"order":1,"content":"B. 新 (xīn)","isCorrect":false},{"order":2,"content":"C. 旧 (jiù)","isCorrect":false},{"order":3,"content":"D. 难看 (nánkàn)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk3synq008","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 8. Từ trái nghĩa với “矮” (ǎi) là:","payload":{"options":[{"order":0,"content":"A. 胖 (pàng)","isCorrect":false},{"order":1,"content":"B. 瘦 (shòu)","isCorrect":false},{"order":2,"content":"C. 高 (gāo)","isCorrect":true},{"order":3,"content":"D. 短 (duǎn)","isCorrect":false}]},"question_order":8,"points":1},
  {"id":"hsk3synq009","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 9. 他看起来___二十岁，其实已经三十多了。\nTā kàn qilai ___ èrshí suì, qíshí yǐjīng sānshí duō le.","payload":{"options":[{"order":0,"content":"A. 一定 (yídìng)","isCorrect":false},{"order":1,"content":"B. 已经 (yǐjīng)","isCorrect":false},{"order":2,"content":"C. 一共 (yígòng)","isCorrect":false},{"order":3,"content":"D. 只有 (zhǐyǒu)","isCorrect":true}]},"question_order":9,"points":1},
  {"id":"hsk3synq010","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 10. 你想去哪儿，我们___去哪儿。\nNǐ xiǎng qù nǎr, wǒmen ___ qù nǎr.","payload":{"options":[{"order":0,"content":"A. 才 (cái)","isCorrect":false},{"order":1,"content":"B. 就 (jiù)","isCorrect":true},{"order":2,"content":"C. 也 (yě)","isCorrect":false},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk3synq011","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 11. 这家饭馆的菜又好吃___便宜。\nZhè jiā fànguǎn de cài yòu hǎochī ___ piányi.","payload":{"options":[{"order":0,"content":"A. 又 (yòu)","isCorrect":true},{"order":1,"content":"B. 也 (yě)","isCorrect":false},{"order":2,"content":"C. 还 (hái)","isCorrect":false},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":11,"points":1},
  {"id":"hsk3synq012","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 12. 电影八点开始，他八点半___来。\nDiànyǐng bā diǎn kāishǐ, tā bā diǎn bàn ___ lái.","payload":{"options":[{"order":0,"content":"A. 就 (jiù)","isCorrect":false},{"order":1,"content":"B. 都 (dōu)","isCorrect":false},{"order":2,"content":"C. 才 (cái)","isCorrect":true},{"order":3,"content":"D. 再 (zài)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk3synq013","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 13. ___小王以外，别的同学都去了。\n___ Xiǎo Wáng yǐwài, biéde tóngxué dōu qù le.","payload":{"options":[{"order":0,"content":"A. 除了 (chúle)","isCorrect":true},{"order":1,"content":"B. 因为 (yīnwèi)","isCorrect":false},{"order":2,"content":"C. 如果 (rúguǒ)","isCorrect":false},{"order":3,"content":"D. 只要 (zhǐyào)","isCorrect":false}]},"question_order":13,"points":1},
  {"id":"hsk3synq014","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 14. 如果明天下雨，我们___不去爬山了。\nRúguǒ míngtiān xià yǔ, wǒmen ___ bú qù páshān le.","payload":{"options":[{"order":0,"content":"A. 才 (cái)","isCorrect":false},{"order":1,"content":"B. 还 (hái)","isCorrect":false},{"order":2,"content":"C. 都 (dōu)","isCorrect":false},{"order":3,"content":"D. 就 (jiù)","isCorrect":true}]},"question_order":14,"points":1},
  {"id":"hsk3synq015","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 15. 那条裙子比这条___好看。\nNà tiáo qúnzi bǐ zhè tiáo ___ hǎokàn.","payload":{"options":[{"order":0,"content":"A. 很 (hěn)","isCorrect":false},{"order":1,"content":"B. 太 (tài)","isCorrect":false},{"order":2,"content":"C. 更 (gèng)","isCorrect":true},{"order":3,"content":"D. 非常 (fēicháng)","isCorrect":false}]},"question_order":15,"points":1},
  {"id":"hsk3synq016","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 16. 他不但会唱歌，___唱得很好听。\nTā búdàn huì chàng gē, ___ chàng de hěn hǎotīng.","payload":{"options":[{"order":0,"content":"A. 但是 (dànshì)","isCorrect":false},{"order":1,"content":"B. 而且 (érqiě)","isCorrect":true},{"order":2,"content":"C. 所以 (suǒyǐ)","isCorrect":false},{"order":3,"content":"D. 可是 (kěshì)","isCorrect":false}]},"question_order":16,"points":1},
  {"id":"hsk3synq017","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 17. 我在医院住了一个星期___院。\nWǒ zài yīyuàn zhùle yí ge xīngqī ___ yuàn.","payload":{"options":[{"order":0,"content":"A. 了 (le)","isCorrect":false},{"order":1,"content":"B. 的 (de)","isCorrect":true},{"order":2,"content":"C. 过 (guo)","isCorrect":false},{"order":3,"content":"D. 着 (zhe)","isCorrect":false}]},"question_order":17,"points":1},
  {"id":"hsk3synq018","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 18. ___提高汉语水平，他每天都认真复习。\n___ tígāo Hànyǔ shuǐpíng, tā měi tiān dōu rènzhēn fùxí.","payload":{"options":[{"order":0,"content":"A. 为了 (wèile)","isCorrect":true},{"order":1,"content":"B. 因为 (yīnwèi)","isCorrect":false},{"order":2,"content":"C. 虽然 (suīrán)","isCorrect":false},{"order":3,"content":"D. 如果 (rúguǒ)","isCorrect":false}]},"question_order":18,"points":1},
  {"id":"hsk3synq019","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 19. 这么多作业，我今天做不___。\nZhème duō zuòyè, wǒ jīntiān zuò bu ___.","payload":{"options":[{"order":0,"content":"A. 懂 (dǒng)","isCorrect":false},{"order":1,"content":"B. 到 (dào)","isCorrect":false},{"order":2,"content":"C. 见 (jiàn)","isCorrect":false},{"order":3,"content":"D. 完 (wán)","isCorrect":true}]},"question_order":19,"points":1},
  {"id":"hsk3synq020","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 20. 雨越下___大了。\nYǔ yuè xià ___ dà le.","payload":{"options":[{"order":0,"content":"A. 很 (hěn)","isCorrect":false},{"order":1,"content":"B. 更 (gèng)","isCorrect":false},{"order":2,"content":"C. 越 (yuè)","isCorrect":true},{"order":3,"content":"D. 都 (dōu)","isCorrect":false}]},"question_order":20,"points":1},
  {"id":"hsk3synq021","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 21. 请你___空调关上。\nQǐng nǐ ___ kōngtiáo guānshang.","payload":{"options":[{"order":0,"content":"A. 被 (bèi)","isCorrect":false},{"order":1,"content":"B. 向 (xiàng)","isCorrect":false},{"order":2,"content":"C. 把 (bǎ)","isCorrect":true},{"order":3,"content":"D. 比 (bǐ)","isCorrect":false}]},"question_order":21,"points":1},
  {"id":"hsk3synq022","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 22. 你明天去___后天去？\nNǐ míngtiān qù ___ hòutiān qù?","payload":{"options":[{"order":0,"content":"A. 或者 (huòzhě)","isCorrect":false},{"order":1,"content":"B. 还是 (háishi)","isCorrect":true},{"order":2,"content":"C. 和 (hé)","isCorrect":false},{"order":3,"content":"D. 而且 (érqiě)","isCorrect":false}]},"question_order":22,"points":1},
  {"id":"hsk3synq023","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 23. 周末我___去公园，___在家看书。\nZhōumò wǒ ___ qù gōngyuán, ___ zài jiā kàn shū.","payload":{"options":[{"order":0,"content":"A. 还是……还是……","isCorrect":false},{"order":1,"content":"B. 一边……一边……","isCorrect":false},{"order":2,"content":"C. 越……越……","isCorrect":false},{"order":3,"content":"D. 或者……或者……","isCorrect":true}]},"question_order":23,"points":1},
  {"id":"hsk3synq024","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 24. ___我来说，数学太难了。\n___ wǒ lái shuō, shùxué tài nán le.","payload":{"options":[{"order":0,"content":"A. 对 (duì)","isCorrect":true},{"order":1,"content":"B. 在 (zài)","isCorrect":false},{"order":2,"content":"C. 从 (cóng)","isCorrect":false},{"order":3,"content":"D. 向 (xiàng)","isCorrect":false}]},"question_order":24,"points":1},
  {"id":"hsk3synq025","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 25. 我的手机___弟弟拿走了。\nWǒ de shǒujī ___ dìdi názǒu le.","payload":{"options":[{"order":0,"content":"A. 把 (bǎ)","isCorrect":false},{"order":1,"content":"B. 向 (xiàng)","isCorrect":false},{"order":2,"content":"C. 比 (bǐ)","isCorrect":false},{"order":3,"content":"D. 被 (bèi)","isCorrect":true}]},"question_order":25,"points":1},
  {"id":"hsk3synq026","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 26. 我们先去吃饭，___去看电影。\nWǒmen xiān qù chī fàn, ___ qù kàn diànyǐng.","payload":{"options":[{"order":0,"content":"A. 然后 (ránhòu)","isCorrect":true},{"order":1,"content":"B. 以前 (yǐqián)","isCorrect":false},{"order":2,"content":"C. 所以 (suǒyǐ)","isCorrect":false},{"order":3,"content":"D. 但是 (dànshì)","isCorrect":false}]},"question_order":26,"points":1},
  {"id":"hsk3synq027","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 27. ___医生的要求，他每天都要吃药。\n___ yīshēng de yāoqiú, tā měi tiān dōu yào chī yào.","payload":{"options":[{"order":0,"content":"A. 关于 (guānyú)","isCorrect":false},{"order":1,"content":"B. 根据 (gēnjù)","isCorrect":true},{"order":2,"content":"C. 为了 (wèile)","isCorrect":false},{"order":3,"content":"D. 对 (duì)","isCorrect":false}]},"question_order":27,"points":1},
  {"id":"hsk3synq028","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 28. 同学们一个___个地走进了教室。\nTóngxuémen yí ge ___ ge de zǒu jìnle jiàoshì.","payload":{"options":[{"order":0,"content":"A. 两 (liǎng)","isCorrect":false},{"order":1,"content":"B. 每 (měi)","isCorrect":false},{"order":2,"content":"C. 一 (yí)","isCorrect":true},{"order":3,"content":"D. 个 (gè)","isCorrect":false}]},"question_order":28,"points":1},
  {"id":"hsk3synq029","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 29. 天气一会儿冷，___热。\nTiānqì yíhuìr lěng, ___ rè.","payload":{"options":[{"order":0,"content":"A. 一会儿 (yíhuìr)","isCorrect":true},{"order":1,"content":"B. 一边 (yìbiān)","isCorrect":false},{"order":2,"content":"C. 又 (yòu)","isCorrect":false},{"order":3,"content":"D. 也 (yě)","isCorrect":false}]},"question_order":29,"points":1},
  {"id":"hsk3synq030","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 30. 我们要多___认真的人学习。\nWǒmen yào duō ___ rènzhēn de rén xuéxí.","payload":{"options":[{"order":0,"content":"A. 对 (duì)","isCorrect":false},{"order":1,"content":"B. 把 (bǎ)","isCorrect":false},{"order":2,"content":"C. 向 (xiàng)","isCorrect":true},{"order":3,"content":"D. 被 (bèi)","isCorrect":false}]},"question_order":30,"points":1},
  {"id":"hsk3synq031","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 31. ___多练习，才能说好汉语。\n___ duō liànxí, cái néng shuōhǎo Hànyǔ.","payload":{"options":[{"order":0,"content":"A. 只要 (zhǐyào)","isCorrect":false},{"order":1,"content":"B. 如果 (rúguǒ)","isCorrect":false},{"order":2,"content":"C. 虽然 (suīrán)","isCorrect":false},{"order":3,"content":"D. 只有 (zhǐyǒu)","isCorrect":true}]},"question_order":31,"points":1},
  {"id":"hsk3synq032","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 32. 只要你努力，___一定能学好。\nZhǐyào nǐ nǔlì, ___ yídìng néng xuéhǎo.","payload":{"options":[{"order":0,"content":"A. 才 (cái)","isCorrect":false},{"order":1,"content":"B. 就 (jiù)","isCorrect":true},{"order":2,"content":"C. 都 (dōu)","isCorrect":false},{"order":3,"content":"D. 还 (hái)","isCorrect":false}]},"question_order":32,"points":1},
  {"id":"hsk3synq033","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 33. 我___到家，你就打电话来了。\nWǒ ___ dào jiā, nǐ jiù dǎ diànhuà lái le.","payload":{"options":[{"order":0,"content":"A. 刚才 (gāngcái)","isCorrect":false},{"order":1,"content":"B. 刚 (gāng)","isCorrect":true},{"order":2,"content":"C. 以前 (yǐqián)","isCorrect":false},{"order":3,"content":"D. 已经 (yǐjīng)","isCorrect":false}]},"question_order":33,"points":1},
  {"id":"hsk3synq034","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 34. A: 你的汉语说得真好！\nB: ____\nA: Nǐ de Hànyǔ shuō de zhēn hǎo!","payload":{"options":[{"order":0,"content":"A. 不客气 (bú kèqi)","isCorrect":false},{"order":1,"content":"B. 没关系 (méi guānxi)","isCorrect":false},{"order":2,"content":"C. 对不起 (duìbuqǐ)","isCorrect":false},{"order":3,"content":"D. 哪里哪里 (nǎlǐ nǎlǐ)","isCorrect":true}]},"question_order":34,"points":1},
  {"id":"hsk3synq035","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 35. 我以为她是学生，后来才知道她是老师。\n(Wǒ yǐwéi tā shì xuéshēng, hòulái cái zhīdào tā shì lǎoshī.)\n★ 她是做什么的？(Tā shì zuò shénme de?)","payload":{"options":[{"order":0,"content":"A. 老师 (lǎoshī)","isCorrect":true},{"order":1,"content":"B. 学生 (xuéshēng)","isCorrect":false},{"order":2,"content":"C. 医生 (yīshēng)","isCorrect":false}]},"question_order":35,"points":1},
  {"id":"hsk3synq036","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 36. 小王每天早上七点就出门，晚上九点才回家，工作很忙。\n(Xiǎo Wáng měi tiān zǎoshang qī diǎn jiù chūmén, wǎnshang jiǔ diǎn cái huí jiā, gōngzuò hěn máng.)\n★ 小王几点回家？(Xiǎo Wáng jǐ diǎn huí jiā?)","payload":{"options":[{"order":0,"content":"A. 七点 (qī diǎn)","isCorrect":false},{"order":1,"content":"B. 八点 (bā diǎn)","isCorrect":false},{"order":2,"content":"C. 九点 (jiǔ diǎn)","isCorrect":true}]},"question_order":36,"points":1},
  {"id":"hsk3synq037","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 37. 这双鞋不但好看，而且很便宜，只要一百块。\n(Zhè shuāng xié búdàn hǎokàn, érqiě hěn piányi, zhǐ yào yìbǎi kuài.)\n★ 这双鞋怎么样？(Zhè shuāng xié zěnmeyàng?)","payload":{"options":[{"order":0,"content":"A. 很贵 (hěn guì)","isCorrect":false},{"order":1,"content":"B. 又好看又便宜 (yòu hǎokàn yòu piányi)","isCorrect":true},{"order":2,"content":"C. 不好看 (bù hǎokàn)","isCorrect":false}]},"question_order":37,"points":1},
  {"id":"hsk3synq038","section_id":"hsk3syns01","question_type":"SINGLE_CHOICE","prompt":"Câu 38. 春天来了，天气越来越热，公园里的花都开了。\n(Chūntiān lái le, tiānqì yuè lái yuè rè, gōngyuán li de huā dōu kāi le.)\n★ 现在是什么季节？(Xiànzài shì shénme jìjié?)","payload":{"options":[{"order":0,"content":"A. 春天 (chūntiān)","isCorrect":true},{"order":1,"content":"B. 秋天 (qiūtiān)","isCorrect":false},{"order":2,"content":"C. 冬天 (dōngtiān)","isCorrect":false}]},"question_order":38,"points":1},
  {"id":"hsk3synq039","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 39. Sắp xếp thành câu: 看起来 (kàn qilai) / 很 (hěn) / 他 (tā) / 年轻 (niánqīng)","payload":{"orderedTokens":["他","看起来","很","年轻"]},"question_order":1,"points":1},
  {"id":"hsk3synq040","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 40. Sắp xếp thành câu: 你 (nǐ) / 想吃什么 (xiǎng chī shénme) / 点什么 (diǎn shénme) / 就 (jiù)","payload":{"orderedTokens":["你","想吃什么","就","点什么"]},"question_order":2,"points":1},
  {"id":"hsk3synq041","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 41. Sắp xếp thành câu: 挺 (tǐng) / 的 (de) / 这个小区 (zhège xiǎoqū) / 安静 (ānjìng)","payload":{"orderedTokens":["这个小区","挺","安静","的"]},"question_order":3,"points":1},
  {"id":"hsk3synq042","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 42. Sắp xếp thành câu: 除了 (chúle) / 以外 (yǐwài) / 还 (hái) / 我 (wǒ) / 喜欢游泳 (xǐhuan yóuyǒng) / 跑步 (pǎobù)","payload":{"orderedTokens":["除了","跑步","以外","我","还","喜欢游泳"]},"question_order":4,"points":1},
  {"id":"hsk3synq043","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 43. Sắp xếp thành câu: 越来越 (yuè lái yuè) / 了 (le) / 他的汉语 (tā de Hànyǔ) / 好 (hǎo)","payload":{"orderedTokens":["他的汉语","越来越","好","了"]},"question_order":5,"points":1},
  {"id":"hsk3synq044","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 44. Sắp xếp thành câu: 不但 (búdàn) / 而且 (érqiě) / 这家宾馆 (zhè jiā bīnguǎn) / 便宜 (piányi) / 很干净 (hěn gānjìng)","payload":{"orderedTokens":["这家宾馆","不但","便宜","而且","很干净"]},"question_order":6,"points":1},
  {"id":"hsk3synq045","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 45. Sắp xếp thành câu: 把 (bǎ) / 请 (qǐng) / 还给我 (huán gěi wǒ) / 书 (shū)","payload":{"orderedTokens":["请","把","书","还给我"]},"question_order":7,"points":1},
  {"id":"hsk3synq046","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 46. Sắp xếp thành câu: 听得懂 (tīng de dǒng) / 你 (nǐ) / 吗 (ma) / 老师的话 (lǎoshī de huà)","payload":{"orderedTokens":["老师的话","你","听得懂","吗"],"acceptedAnswers":["你听得懂老师的话吗"]},"question_order":8,"points":1},
  {"id":"hsk3synq047","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 47. Sắp xếp thành câu: 被 (bèi) / 我的自行车 (wǒ de zìxíngchē) / 骑走了 (qízǒu le) / 别人 (biérén)","payload":{"orderedTokens":["我的自行车","被","别人","骑走了"]},"question_order":9,"points":1},
  {"id":"hsk3synq048","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 48. Sắp xếp thành câu: 一边 (yìbiān) / 一边 (yìbiān) / 他 (tā) / 听音乐 (tīng yīnyuè) / 做作业 (zuò zuòyè)","payload":{"orderedTokens":["他","一边","听音乐","一边","做作业"]},"question_order":10,"points":1},
  {"id":"hsk3synq049","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 49. Sắp xếp thành câu: 只有 (zhǐyǒu) / 才 (cái) / 努力学习 (nǔlì xuéxí) / 能考好 (néng kǎohǎo)","payload":{"orderedTokens":["只有","努力学习","才","能考好"]},"question_order":11,"points":1},
  {"id":"hsk3synq050","section_id":"hsk3syns02","question_type":"ORDERING","prompt":"Câu 50. Sắp xếp thành câu: 从 (cóng) / 起 (qǐ) / 我 (wǒ) / 明天 (míngtiān) / 要早点儿睡觉 (yào zǎo diǎnr shuìjiào)","payload":{"orderedTokens":["从","明天","起","我","要早点儿睡觉"]},"question_order":12,"points":1},
  {"id":"hsk3synq051","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 51. 你想去哪儿，我们就去哪儿。\n(Nǐ xiǎng qù nǎr, wǒmen jiù qù nǎr.)","payload":{"answerKey":"Bạn muốn đi đâu thì chúng ta đi đó."},"question_order":1,"points":1},
  {"id":"hsk3synq052","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 52. 这个小区挺好的，环境很好，也很安静。\n(Zhège xiǎoqū tǐng hǎo de, huánjìng hěn hǎo, yě hěn ānjìng.)","payload":{"answerKey":"Khu dân cư này khá tốt, môi trường rất tốt, cũng rất yên tĩnh."},"question_order":2,"points":1},
  {"id":"hsk3synq053","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 53. 我昨天晚上十二点才睡觉，所以今天很累。\n(Wǒ zuótiān wǎnshang shí'èr diǎn cái shuìjiào, suǒyǐ jīntiān hěn lèi.)","payload":{"answerKey":"Tối qua 12 giờ tôi mới đi ngủ, nên hôm nay rất mệt."},"question_order":3,"points":1},
  {"id":"hsk3synq054","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 54. 如果明天天气好，我们就去爬山吧。\n(Rúguǒ míngtiān tiānqì hǎo, wǒmen jiù qù páshān ba.)","payload":{"answerKey":"Nếu ngày mai trời đẹp, chúng ta đi leo núi nhé."},"question_order":4,"points":1},
  {"id":"hsk3synq055","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 55. 为了身体健康，他每天早上都去跑步。\n(Wèile shēntǐ jiànkāng, tā měi tiān zǎoshang dōu qù pǎobù.)","payload":{"answerKey":"Để có sức khỏe tốt, sáng nào anh ấy cũng đi chạy bộ."},"question_order":5,"points":1},
  {"id":"hsk3synq056","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 56. 雨越下越大，看来我们今天出不去了。\n(Yǔ yuè xià yuè dà, kànlái wǒmen jīntiān chū bu qù le.)","payload":{"answerKey":"Mưa càng lúc càng to, xem ra hôm nay chúng ta không ra ngoài được rồi."},"question_order":6,"points":1},
  {"id":"hsk3synq057","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 57. 对我来说，学汉语最难的是写汉字。\n(Duì wǒ lái shuō, xué Hànyǔ zuì nán de shì xiě Hànzì.)","payload":{"answerKey":"Đối với tôi, khó nhất khi học tiếng Trung là viết chữ Hán."},"question_order":7,"points":1},
  {"id":"hsk3synq058","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 58. 我的雨伞被同事借走了。\n(Wǒ de yǔsǎn bèi tóngshì jièzǒu le.)","payload":{"answerKey":"Ô của tôi bị đồng nghiệp mượn mất rồi."},"question_order":8,"points":1},
  {"id":"hsk3synq059","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 59. 只要你坚持练习，就一定能提高水平。\n(Zhǐyào nǐ jiānchí liànxí, jiù yídìng néng tígāo shuǐpíng.)","payload":{"answerKey":"Chỉ cần bạn kiên trì luyện tập, nhất định sẽ nâng cao được trình độ."},"question_order":9,"points":1},
  {"id":"hsk3synq060","section_id":"hsk3syns03","question_type":"TRANSLATION_ZH_VI","prompt":"Câu 60. 关于这个问题，我们明天开会再说吧。\n(Guānyú zhège wèntí, wǒmen míngtiān kāihuì zài shuō ba.)","payload":{"answerKey":"Về vấn đề này, ngày mai chúng ta họp rồi bàn tiếp nhé."},"question_order":10,"points":1},
  {"id":"hsk3synq061","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 61. Cô ấy trông có vẻ rất trẻ.","payload":{"answerKey":"她看起来很年轻。","acceptedAnswers":["她看上去很年轻。"]},"question_order":1,"points":1},
  {"id":"hsk3synq062","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 62. Ngoài tiếng Trung ra, tôi còn thích học toán.","payload":{"answerKey":"除了汉语以外，我还喜欢学数学。"},"question_order":2,"points":1},
  {"id":"hsk3synq063","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 63. Nếu bạn bận thì không cần đến đâu.","payload":{"answerKey":"如果你很忙，就不用来了。"},"question_order":3,"points":1},
  {"id":"hsk3synq064","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 64. Chiếc váy này không những đẹp mà còn rẻ.","payload":{"answerKey":"这条裙子不但漂亮，而且很便宜。"},"question_order":4,"points":1},
  {"id":"hsk3synq065","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 65. Hôm qua tôi chơi bóng hai tiếng đồng hồ.","payload":{"answerKey":"我昨天打了两个小时的球。","acceptedAnswers":["我昨天打了两个小时球。"]},"question_order":5,"points":1},
  {"id":"hsk3synq066","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 66. Lời thầy giáo nói tôi nghe không hiểu.","payload":{"answerKey":"老师说的话我听不懂。"},"question_order":6,"points":1},
  {"id":"hsk3synq067","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 67. Bạn để điện thoại lên bàn đi. (dùng câu chữ 把)","payload":{"answerKey":"你把手机放在桌子上吧。"},"question_order":7,"points":1},
  {"id":"hsk3synq068","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 68. Cuốn sách của tôi bị bạn học mượn mất rồi.","payload":{"answerKey":"我的书被同学借走了。"},"question_order":8,"points":1},
  {"id":"hsk3synq069","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 69. Chúng ta ăn cơm trước, sau đó đi xem phim.","payload":{"answerKey":"我们先吃饭，然后去看电影。","acceptedAnswers":["我们先吃饭，再去看电影。"]},"question_order":9,"points":1},
  {"id":"hsk3synq070","section_id":"hsk3syns04","question_type":"TRANSLATION_VI_ZH","prompt":"Câu 70. Chỉ cần bạn cố gắng là có thể học tốt tiếng Trung.","payload":{"answerKey":"只要你努力，就能学好汉语。"},"question_order":10,"points":1},
  {"id":"hsk3synq071","section_id":"hsk3syns05","question_type":"TRUE_FALSE","prompt":"Câu 71. 白家月是去年来北京的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":1,"points":1},
  {"id":"hsk3synq072","section_id":"hsk3syns05","question_type":"TRUE_FALSE","prompt":"Câu 72. 白家月刚来北京的时候很习惯这里的生活。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":2,"points":1},
  {"id":"hsk3synq073","section_id":"hsk3syns05","question_type":"TRUE_FALSE","prompt":"Câu 73. 白家月住的小区很安静。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":3,"points":1},
  {"id":"hsk3synq074","section_id":"hsk3syns05","question_type":"SINGLE_CHOICE","prompt":"Câu 74. 谁常常帮助白家月？(Shéi chángcháng bāngzhù Bái Jiāyuè?)","payload":{"options":[{"order":0,"content":"A. 她的老师 (tā de lǎoshī)","isCorrect":false},{"order":1,"content":"B. 李文 (Lǐ Wén)","isCorrect":true},{"order":2,"content":"C. 她的邻居 (tā de línjū)","isCorrect":false}]},"question_order":4,"points":1},
  {"id":"hsk3synq075","section_id":"hsk3syns05","question_type":"SINGLE_CHOICE","prompt":"Câu 75. 白家月参加了什么比赛？(Bái Jiāyuè cānjiāle shénme bǐsài?)","payload":{"options":[{"order":0,"content":"A. 网球比赛 (wǎngqiú bǐsài)","isCorrect":false},{"order":1,"content":"B. 羽毛球比赛 (yǔmáoqiú bǐsài)","isCorrect":true},{"order":2,"content":"C. 运动会 (yùndònghuì)","isCorrect":false}]},"question_order":5,"points":1},
  {"id":"hsk3synq076","section_id":"hsk3syns05","question_type":"SINGLE_CHOICE","prompt":"Câu 76. 白家月明年打算做什么？(Bái Jiāyuè míngnián dǎsuàn zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 回法国 (huí Fǎguó)","isCorrect":false},{"order":1,"content":"B. 去南京和西安 (qù Nánjīng hé Xī'ān)","isCorrect":true},{"order":2,"content":"C. 参加比赛 (cānjiā bǐsài)","isCorrect":false}]},"question_order":6,"points":1},
  {"id":"hsk3synq077","section_id":"hsk3syns05","question_type":"TRUE_FALSE","prompt":"Câu 77. 朋友们是上个周末来“我”家的。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":7,"points":1},
  {"id":"hsk3synq078","section_id":"hsk3syns05","question_type":"TRUE_FALSE","prompt":"Câu 78. “我”做了鱼和羊肉。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":false},{"order":1,"content":"Sai (×)","isCorrect":true}]},"question_order":8,"points":1},
  {"id":"hsk3synq079","section_id":"hsk3syns05","question_type":"TRUE_FALSE","prompt":"Câu 79. 他们看了一个关于大熊猫的节目。","payload":{"options":[{"order":0,"content":"Đúng (√)","isCorrect":true},{"order":1,"content":"Sai (×)","isCorrect":false}]},"question_order":9,"points":1},
  {"id":"hsk3synq080","section_id":"hsk3syns05","question_type":"SINGLE_CHOICE","prompt":"Câu 80. 他们先做什么？(Tāmen xiān zuò shénme?)","payload":{"options":[{"order":0,"content":"A. 做饭 (zuò fàn)","isCorrect":false},{"order":1,"content":"B. 去超市买东西 (qù chāoshì mǎi dōngxi)","isCorrect":true},{"order":2,"content":"C. 看节目 (kàn jiémù)","isCorrect":false}]},"question_order":10,"points":1},
  {"id":"hsk3synq081","section_id":"hsk3syns05","question_type":"SINGLE_CHOICE","prompt":"Câu 81. 朋友们大概几点离开？(Péngyoumen dàgài jǐ diǎn líkāi?)","payload":{"options":[{"order":0,"content":"A. 七点 (qī diǎn)","isCorrect":false},{"order":1,"content":"B. 八点 (bā diǎn)","isCorrect":false},{"order":2,"content":"C. 九点 (jiǔ diǎn)","isCorrect":true}]},"question_order":11,"points":1},
  {"id":"hsk3synq082","section_id":"hsk3syns05","question_type":"SINGLE_CHOICE","prompt":"Câu 82. 朋友们送给“我”什么？(Péngyoumen sòng gěi “wǒ” shénme?)","payload":{"options":[{"order":0,"content":"A. 一个相机 (yí ge xiàngjī)","isCorrect":true},{"order":1,"content":"B. 一本书 (yì běn shū)","isCorrect":false},{"order":2,"content":"C. 一个蛋糕 (yí ge dàngāo)","isCorrect":false}]},"question_order":12,"points":1},
  {"id":"hsk3synq083","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 83. Wǒ de hù (zhào) bú jiàn le.\n我的护（..........）不见了。","payload":{"answerKey":"照","pinyinHint":"zhào"},"question_order":1,"points":1},
  {"id":"hsk3synq084","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 84. Zhège xiǎo (qū) tǐng ānjìng de.\n这个小（..........）挺安静的。","payload":{"answerKey":"区","pinyinHint":"qū"},"question_order":2,"points":1},
  {"id":"hsk3synq085","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 85. Tā gǎn (mào) le, zài jiā xiūxi.\n他感（..........）了，在家休息。","payload":{"answerKey":"冒","pinyinHint":"mào"},"question_order":3,"points":1},
  {"id":"hsk3synq086","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 86. Wèile jiàn (kāng), tā měi tiān duànliàn.\n为了健（..........），他每天锻炼。","payload":{"answerKey":"康","pinyinHint":"kāng"},"question_order":4,"points":1},
  {"id":"hsk3synq087","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 87. Qǐng bǎ kōng (tiáo) guānshang.\n请把空（..........）关上。","payload":{"answerKey":"调","pinyinHint":"tiáo"},"question_order":5,"points":1},
  {"id":"hsk3synq088","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 88. Wǒ de xīn lín (jū) hěn rèqíng.\n我的新邻（..........）很热情。","payload":{"answerKey":"居","pinyinHint":"jū"},"question_order":6,"points":1},
  {"id":"hsk3synq089","section_id":"hsk3syns06","question_type":"PINYIN_FILL","prompt":"Câu 89. Zhǐyào jiān (chí), jiù néng xuéhǎo.\n只要坚（..........），就能学好。","payload":{"answerKey":"持","pinyinHint":"chí"},"question_order":7,"points":1},
  {"id":"hsk3synq090","section_id":"hsk3syns07","question_type":"ESSAY","prompt":"Câu 90. Viết một đoạn văn khoảng 80–100 chữ Hán giới thiệu thành phố bạn đang sống và cuộc sống học tập của bạn.\nGợi ý dùng: 挺……的、除了……以外，……还……、不但……而且……、越来越、为了、只要……就……","payload":{"rubric":"Chấm theo thang 10 điểm: nội dung đủ ý (3 điểm); dùng đúng ít nhất 3 cấu trúc gợi ý (4 điểm); chữ Hán viết đúng (3 điểm). Mỗi lỗi ngữ pháp hoặc chữ sai trừ 0,5 điểm.\n\nBài viết mẫu trong tài liệu (tham khảo): 我住在河内，这是一个挺漂亮的城市。河内的冬天不太冷，夏天比较热。我们家住在一个新小区里，小区不但安静，而且很干净，附近还有公园和超市，生活很方便。除了学习以外，我还喜欢跑步和打羽毛球。为了提高汉语水平，我每天都认真复习。我觉得只要坚持努力，我的汉语就会越来越好。"},"question_order":1,"points":10}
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
  IF (SELECT COUNT(*) FROM "CourseAssessmentSection" WHERE "assessmentId" = 'hsk3synthesisassessment20261218') <> 7 THEN
    RAISE EXCEPTION 'HSK 3 synthesis seed did not create all 7 sections';
  END IF;

  IF (
    SELECT COUNT(*)
    FROM "CourseAssessmentQuestion" question
    JOIN "CourseAssessmentSection" section ON section."id" = question."sectionId"
    WHERE section."assessmentId" = 'hsk3synthesisassessment20261218'
  ) <> 90 THEN
    RAISE EXCEPTION 'HSK 3 synthesis seed did not create all 90 questions';
  END IF;

  IF EXISTS (
    SELECT expected.section_id
    FROM (VALUES
      ('hsk3syns01', 38),
      ('hsk3syns02', 12),
      ('hsk3syns03', 10),
      ('hsk3syns04', 10),
      ('hsk3syns05', 12),
      ('hsk3syns06', 7),
      ('hsk3syns07', 1)
    ) AS expected(section_id, question_count)
    LEFT JOIN (
      SELECT "sectionId", COUNT(*)::INTEGER AS question_count
      FROM "CourseAssessmentQuestion"
      GROUP BY "sectionId"
    ) actual ON actual."sectionId" = expected.section_id
    WHERE COALESCE(actual.question_count, 0) <> expected.question_count
  ) THEN
    RAISE EXCEPTION 'HSK 3 synthesis seed has an unexpected question distribution';
  END IF;
END
$verify$;
