export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      achievements: {
        Row: {
          code: string
          id: string
          metadata: NonNullable<Json>
          unlocked_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          id?: string
          metadata?: NonNullable<Json>
          unlocked_at?: string
          user_id?: string
        }
        Update: {
          code?: string
          id?: string
          metadata?: NonNullable<Json>
          unlocked_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_conversations: {
        Row: {
          context: NonNullable<Json>
          created_at: string
          id: string
          last_message_at: string
          subject_id: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          last_message_at?: string
          subject_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          context?: NonNullable<Json>
          created_at?: string
          id?: string
          last_message_at?: string
          subject_id?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_conversations_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      ai_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          metadata: NonNullable<Json>
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role: string
          user_id?: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ai_messages_conversation_id_user_id_fkey"
            columns: ["conversation_id", "user_id"]
            isOneToOne: false
            referencedRelation: "ai_conversations"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      app_settings: {
        Row: {
          description: string | null
          key: string
          updated_at: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          description?: string | null
          key: string
          updated_at?: string
          value: NonNullable<Json>
        }
        Update: {
          description?: string | null
          key?: string
          updated_at?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      bookmarks: {
        Row: {
          created_at: string
          document_id: string | null
          id: string
          kind: string
          note: string | null
          page_number: number | null
          start_seconds: number | null
          subject_id: string | null
          title: string
          updated_at: string
          url: string | null
          user_id: string
          youtube_video_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          document_id?: string | null
          id?: string
          kind: string
          note?: string | null
          page_number?: number | null
          start_seconds?: number | null
          subject_id?: string | null
          title: string
          updated_at?: string
          url?: string | null
          user_id?: string
          youtube_video_id?: string | null
        }
        Update: {
          created_at?: string
          document_id?: string | null
          id?: string
          kind?: string
          note?: string | null
          page_number?: number | null
          start_seconds?: number | null
          subject_id?: string | null
          title?: string
          updated_at?: string
          url?: string | null
          user_id?: string
          youtube_video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookmarks_document_id_user_id_fkey"
            columns: ["document_id", "user_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "bookmarks_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      daily_challenges: {
        Row: {
          challenge_date: string
          code: string
          completed_at: string | null
          created_at: string
          id: string
          target: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_date: string
          code: string
          completed_at?: string | null
          created_at?: string
          id?: string
          target: number
          user_id?: string
        }
        Update: {
          challenge_date?: string
          code?: string
          completed_at?: string | null
          created_at?: string
          id?: string
          target?: number
          user_id?: string
        }
        Relationships: []
      }
      document_conversion_history: {
        Row: {
          created_at: string
          duration_ms: number | null
          error_message: string | null
          id: string
          input_document_ids: string[]
          input_names: string[]
          operation: string
          options: NonNullable<Json>
          output_document_id: string | null
          output_name: string | null
          output_size_bytes: number | null
          provider: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          input_document_ids?: string[]
          input_names?: string[]
          operation: string
          options?: NonNullable<Json>
          output_document_id?: string | null
          output_name?: string | null
          output_size_bytes?: number | null
          provider?: string
          status: string
          user_id?: string
        }
        Update: {
          created_at?: string
          duration_ms?: number | null
          error_message?: string | null
          id?: string
          input_document_ids?: string[]
          input_names?: string[]
          operation?: string
          options?: NonNullable<Json>
          output_document_id?: string | null
          output_name?: string | null
          output_size_bytes?: number | null
          provider?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_conversion_history_output_document_id_user_id_fkey"
            columns: ["output_document_id", "user_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      documents: {
        Row: {
          content_hash: string | null
          created_at: string
          deleted_at: string | null
          extracted_text: string | null
          file_extension: string
          folder_id: string | null
          id: string
          is_favorite: boolean
          kind: string
          last_opened_at: string | null
          mime_type: string
          name: string
          page_count: number | null
          search_vector: unknown
          size_bytes: number
          source: string
          storage_path: string
          subject_id: string | null
          text_source: string | null
          trash_batch_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          extracted_text?: string | null
          file_extension: string
          folder_id?: string | null
          id?: string
          is_favorite?: boolean
          kind: string
          last_opened_at?: string | null
          mime_type: string
          name: string
          page_count?: number | null
          search_vector?: never
          size_bytes: number
          source?: string
          storage_path: string
          subject_id?: string | null
          text_source?: string | null
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          content_hash?: string | null
          created_at?: string
          deleted_at?: string | null
          extracted_text?: string | null
          file_extension?: string
          folder_id?: string | null
          id?: string
          is_favorite?: boolean
          kind?: string
          last_opened_at?: string | null
          mime_type?: string
          name?: string
          page_count?: number | null
          search_vector?: never
          size_bytes?: number
          source?: string
          storage_path?: string
          subject_id?: string | null
          text_source?: string | null
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "documents_folder_id_subject_id_user_id_fkey"
            columns: ["folder_id", "subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "folders"
            referencedColumns: ["id", "subject_id", "user_id"]
          },
          {
            foreignKeyName: "documents_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      exams: {
        Row: {
          created_at: string
          duration_minutes: number | null
          exam_date: string
          exam_type: string
          id: string
          location: string | null
          reminder_days: number[]
          reminders_sent: number[]
          start_time: string | null
          subject_id: string | null
          syllabus: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number | null
          exam_date: string
          exam_type?: string
          id?: string
          location?: string | null
          reminder_days?: number[]
          reminders_sent?: number[]
          start_time?: string | null
          subject_id?: string | null
          syllabus?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number | null
          exam_date?: string
          exam_type?: string
          id?: string
          location?: string | null
          reminder_days?: number[]
          reminders_sent?: number[]
          start_time?: string | null
          subject_id?: string | null
          syllabus?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exams_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      flashcard_decks: {
        Row: {
          source_message_id: string | null
          color: string
          created_at: string
          deleted_at: string | null
          description: string | null
          id: string
          name: string
          subject_id: string | null
          trash_batch_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          source_message_id?: string | null
          color?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          name: string
          subject_id?: string | null
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          source_message_id?: string | null
          color?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          name?: string
          subject_id?: string | null
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcard_decks_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      flashcard_reviews: {
        Row: {
          card_id: string
          deck_id: string
          duration_ms: number | null
          ease_after: number | null
          id: string
          interval_after: number | null
          interval_before: number | null
          rating: number
          reviewed_at: string
          user_id: string
          was_correct: boolean
        }
        ComputedFields: never
        Insert: {
          card_id: string
          deck_id: string
          duration_ms?: number | null
          ease_after?: number | null
          id?: string
          interval_after?: number | null
          interval_before?: number | null
          rating: number
          reviewed_at?: string
          user_id?: string
          was_correct: boolean
        }
        Update: {
          card_id?: string
          deck_id?: string
          duration_ms?: number | null
          ease_after?: number | null
          id?: string
          interval_after?: number | null
          interval_before?: number | null
          rating?: number
          reviewed_at?: string
          user_id?: string
          was_correct?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "flashcard_reviews_card_id_user_id_fkey"
            columns: ["card_id", "user_id"]
            isOneToOne: false
            referencedRelation: "flashcards"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "flashcard_reviews_deck_id_user_id_fkey"
            columns: ["deck_id", "user_id"]
            isOneToOne: false
            referencedRelation: "flashcard_decks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      flashcards: {
        Row: {
          back: string
          back_image_path: string | null
          correct_count: number
          created_at: string
          deck_id: string
          due_at: string
          ease_factor: number
          explanation: string | null
          front: string
          front_image_path: string | null
          id: string
          incorrect_count: number
          interval_days: number
          is_suspended: boolean
          lapses: number
          last_reviewed_at: string | null
          repetitions: number
          search_vector: unknown
          source: string
          state: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          back: string
          back_image_path?: string | null
          correct_count?: number
          created_at?: string
          deck_id: string
          due_at?: string
          ease_factor?: number
          explanation?: string | null
          front: string
          front_image_path?: string | null
          id?: string
          incorrect_count?: number
          interval_days?: number
          is_suspended?: boolean
          lapses?: number
          last_reviewed_at?: string | null
          repetitions?: number
          search_vector?: never
          source?: string
          state?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          back?: string
          back_image_path?: string | null
          correct_count?: number
          created_at?: string
          deck_id?: string
          due_at?: string
          ease_factor?: number
          explanation?: string | null
          front?: string
          front_image_path?: string | null
          id?: string
          incorrect_count?: number
          interval_days?: number
          is_suspended?: boolean
          lapses?: number
          last_reviewed_at?: string | null
          repetitions?: number
          search_vector?: never
          source?: string
          state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flashcards_deck_id_user_id_fkey"
            columns: ["deck_id", "user_id"]
            isOneToOne: false
            referencedRelation: "flashcard_decks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      folders: {
        Row: {
          color: string | null
          created_at: string
          deleted_at: string | null
          id: string
          is_favorite: boolean
          is_private: boolean
          name: string
          parent_id: string | null
          position: number
          subject_id: string
          trash_batch_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_favorite?: boolean
          is_private?: boolean
          name: string
          parent_id?: string | null
          position?: number
          subject_id: string
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_favorite?: boolean
          is_private?: boolean
          name?: string
          parent_id?: string | null
          position?: number
          subject_id?: string
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "folders_parent_id_subject_id_user_id_fkey"
            columns: ["parent_id", "subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "folders"
            referencedColumns: ["id", "subject_id", "user_id"]
          },
          {
            foreignKeyName: "folders_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      note_pages: {
        Row: {
          created_at: string
          height: number
          id: string
          images: NonNullable<Json>
          note_id: string
          page_number: number
          strokes: NonNullable<Json>
          template: string
          updated_at: string
          user_id: string
          version: number
          width: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          height?: number
          id?: string
          images?: NonNullable<Json>
          note_id: string
          page_number: number
          strokes?: NonNullable<Json>
          template?: string
          updated_at?: string
          user_id?: string
          version?: number
          width?: number
        }
        Update: {
          created_at?: string
          height?: number
          id?: string
          images?: NonNullable<Json>
          note_id?: string
          page_number?: number
          strokes?: NonNullable<Json>
          template?: string
          updated_at?: string
          user_id?: string
          version?: number
          width?: number
        }
        Relationships: [
          {
            foreignKeyName: "note_pages_note_id_user_id_fkey"
            columns: ["note_id", "user_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      note_versions: {
        Row: {
          content: Json | null
          content_text: string
          created_at: string
          id: string
          note_id: string
          pages: Json | null
          reason: string
          title: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          content?: Json | null
          content_text?: string
          created_at?: string
          id?: string
          note_id: string
          pages?: Json | null
          reason?: string
          title: string
          user_id?: string
          version: number
        }
        Update: {
          content?: Json | null
          content_text?: string
          created_at?: string
          id?: string
          note_id?: string
          pages?: Json | null
          reason?: string
          title?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "note_versions_note_id_user_id_fkey"
            columns: ["note_id", "user_id"]
            isOneToOne: false
            referencedRelation: "notes"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notes: {
        Row: {
          content: Json | null
          content_text: string
          created_at: string
          deleted_at: string | null
          folder_id: string | null
          id: string
          is_favorite: boolean
          last_edited_at: string
          note_type: string
          page_count: number
          search_vector: unknown
          subject_id: string | null
          title: string
          trash_batch_id: string | null
          updated_at: string
          user_id: string
          version: number
          word_count: number
        }
        ComputedFields: never
        Insert: {
          content?: Json | null
          content_text?: string
          created_at?: string
          deleted_at?: string | null
          folder_id?: string | null
          id?: string
          is_favorite?: boolean
          last_edited_at?: string
          note_type?: string
          page_count?: number
          search_vector?: never
          subject_id?: string | null
          title?: string
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          word_count?: number
        }
        Update: {
          content?: Json | null
          content_text?: string
          created_at?: string
          deleted_at?: string | null
          folder_id?: string | null
          id?: string
          is_favorite?: boolean
          last_edited_at?: string
          note_type?: string
          page_count?: number
          search_vector?: never
          subject_id?: string | null
          title?: string
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
          version?: number
          word_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "notes_folder_id_subject_id_user_id_fkey"
            columns: ["folder_id", "subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "folders"
            referencedColumns: ["id", "subject_id", "user_id"]
          },
          {
            foreignKeyName: "notes_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          data: NonNullable<Json>
          id: string
          kind: string
          read_at: string | null
          title: string
          url: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind: string
          read_at?: string | null
          title: string
          url?: string | null
          user_id?: string
        }
        Update: {
          body?: string | null
          created_at?: string
          data?: NonNullable<Json>
          id?: string
          kind?: string
          read_at?: string | null
          title?: string
          url?: string | null
          user_id?: string
        }
        Relationships: []
      }
      practice_attempts: {
        Row: {
          answers: NonNullable<Json>
          completed_at: string | null
          created_at: string
          duration_seconds: number | null
          id: string
          max_score: number
          score: number
          started_at: string
          test_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          max_score: number
          score?: number
          started_at?: string
          test_id: string
          user_id?: string
        }
        Update: {
          answers?: NonNullable<Json>
          completed_at?: string | null
          created_at?: string
          duration_seconds?: number | null
          id?: string
          max_score?: number
          score?: number
          started_at?: string
          test_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_attempts_test_id_user_id_fkey"
            columns: ["test_id", "user_id"]
            isOneToOne: false
            referencedRelation: "practice_tests"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      practice_tests: {
        Row: {
          source_message_id: string | null
          created_at: string
          description: string | null
          id: string
          questions: NonNullable<Json>
          source: string
          source_refs: NonNullable<Json>
          subject_id: string | null
          time_limit_seconds: number | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          source_message_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          questions: NonNullable<Json>
          source?: string
          source_refs?: NonNullable<Json>
          subject_id?: string | null
          time_limit_seconds?: number | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          source_message_id?: string | null
          created_at?: string
          description?: string | null
          id?: string
          questions?: NonNullable<Json>
          source?: string
          source_refs?: NonNullable<Json>
          subject_id?: string | null
          time_limit_seconds?: number | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_tests_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_path: string | null
          avatar_url: string | null
          college: string | null
          course: string | null
          created_at: string
          department: string | null
          full_name: string
          id: string
          onboarded_at: string | null
          preferred_study_hours: NonNullable<Json>
          semester: string | null
          study_goal: string | null
          time_zone: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_path?: string | null
          avatar_url?: string | null
          college?: string | null
          course?: string | null
          created_at?: string
          department?: string | null
          full_name?: string
          id: string
          onboarded_at?: string | null
          preferred_study_hours?: NonNullable<Json>
          semester?: string | null
          study_goal?: string | null
          time_zone?: string
          updated_at?: string
        }
        Update: {
          avatar_path?: string | null
          avatar_url?: string | null
          college?: string | null
          course?: string | null
          created_at?: string
          department?: string | null
          full_name?: string
          id?: string
          onboarded_at?: string | null
          preferred_study_hours?: NonNullable<Json>
          semester?: string | null
          study_goal?: string | null
          time_zone?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string | null
          p256dh: string
          updated_at: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string | null
          p256dh: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string | null
          p256dh?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      rate_limits: {
        Row: {
          bucket: string
          request_count: number
          user_id: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          bucket: string
          request_count?: number
          user_id: string
          window_start: string
        }
        Update: {
          bucket?: string
          request_count?: number
          user_id?: string
          window_start?: string
        }
        Relationships: []
      }
      storage_deletion_queue: {
        Row: {
          attempts: number
          bucket_id: string
          created_at: string
          id: number
          is_prefix: boolean
          path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          bucket_id: string
          created_at?: string
          id?: never
          is_prefix?: boolean
          path: string
          user_id: string
        }
        Update: {
          attempts?: number
          bucket_id?: string
          created_at?: string
          id?: never
          is_prefix?: boolean
          path?: string
          user_id?: string
        }
        Relationships: []
      }
      study_goals: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          period: string
          subject_id: string | null
          target_minutes: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          period: string
          subject_id?: string | null
          target_minutes: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          period?: string
          subject_id?: string | null
          target_minutes?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_goals_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      study_journal: {
        Row: {
          content: string
          created_at: string
          distractions: string | null
          energy: number | null
          entry_date: string
          focus_rating: number | null
          highlights: string | null
          id: string
          mood: number | null
          tomorrow_plan: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content?: string
          created_at?: string
          distractions?: string | null
          energy?: number | null
          entry_date: string
          focus_rating?: number | null
          highlights?: string | null
          id?: string
          mood?: number | null
          tomorrow_plan?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          content?: string
          created_at?: string
          distractions?: string | null
          energy?: number | null
          entry_date?: string
          focus_rating?: number | null
          highlights?: string | null
          id?: string
          mood?: number | null
          tomorrow_plan?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      study_sessions: {
        Row: {
          accumulated_seconds: number
          created_at: string
          cycle_number: number | null
          device_id: string | null
          duration_seconds: number
          ended_at: string | null
          id: string
          interruption_count: number
          interruption_seconds: number
          kind: string
          mode: string
          note: string | null
          pause_count: number
          planned_seconds: number | null
          running_since: string | null
          started_at: string
          status: string
          subject_id: string | null
          task_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accumulated_seconds?: number
          created_at?: string
          cycle_number?: number | null
          device_id?: string | null
          duration_seconds?: number
          ended_at?: string | null
          id?: string
          interruption_count?: number
          interruption_seconds?: number
          kind?: string
          mode: string
          note?: string | null
          pause_count?: number
          planned_seconds?: number | null
          running_since?: string | null
          started_at?: string
          status?: string
          subject_id?: string | null
          task_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          accumulated_seconds?: number
          created_at?: string
          cycle_number?: number | null
          device_id?: string | null
          duration_seconds?: number
          ended_at?: string | null
          id?: string
          interruption_count?: number
          interruption_seconds?: number
          kind?: string
          mode?: string
          note?: string | null
          pause_count?: number
          planned_seconds?: number | null
          running_since?: string | null
          started_at?: string
          status?: string
          subject_id?: string | null
          task_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "study_sessions_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "study_sessions_task_id_user_id_fkey"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      subject_groups: {
        Row: {
          created_at: string
          id: string
          is_collapsed: boolean
          name: string
          position: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_collapsed?: boolean
          name: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_collapsed?: boolean
          name?: string
          position?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subjects: {
        Row: {
          archived_at: string | null
          code: string | null
          color: string
          created_at: string
          deleted_at: string | null
          description: string | null
          group_id: string | null
          icon: string
          id: string
          is_archived: boolean
          is_favorite: boolean
          name: string
          position: number
          trash_batch_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          code?: string | null
          color?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          group_id?: string | null
          icon?: string
          id?: string
          is_archived?: boolean
          is_favorite?: boolean
          name: string
          position?: number
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          archived_at?: string | null
          code?: string | null
          color?: string
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          group_id?: string | null
          icon?: string
          id?: string
          is_archived?: boolean
          is_favorite?: boolean
          name?: string
          position?: number
          trash_batch_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subjects_group_id_user_id_fkey"
            columns: ["group_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subject_groups"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      task_completions: {
        Row: {
          completed_at: string
          id: string
          occurrence_date: string
          task_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          id?: string
          occurrence_date: string
          task_id: string
          user_id?: string
        }
        Update: {
          completed_at?: string
          id?: string
          occurrence_date?: string
          task_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "task_completions_task_id_user_id_fkey"
            columns: ["task_id", "user_id"]
            isOneToOne: false
            referencedRelation: "tasks"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      tasks: {
        Row: {
          completed_at: string | null
          created_at: string
          description: string | null
          due_date: string | null
          due_time: string | null
          estimated_minutes: number | null
          id: string
          position: number
          priority: number
          recurrence_rule: string | null
          source: string
          reminder_at: string | null
          reminder_offset_minutes: number | null
          reminder_sent_at: string | null
          status: string
          subject_id: string | null
          task_type: string
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          estimated_minutes?: number | null
          id?: string
          position?: number
          priority?: number
          recurrence_rule?: string | null
          source?: string
          reminder_at?: string | null
          reminder_offset_minutes?: number | null
          reminder_sent_at?: string | null
          status?: string
          subject_id?: string | null
          task_type?: string
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          description?: string | null
          due_date?: string | null
          due_time?: string | null
          estimated_minutes?: number | null
          id?: string
          position?: number
          priority?: number
          recurrence_rule?: string | null
          source?: string
          reminder_at?: string | null
          reminder_offset_minutes?: number | null
          reminder_sent_at?: string | null
          status?: string
          subject_id?: string | null
          task_type?: string
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tasks_subject_id_user_id_fkey"
            columns: ["subject_id", "user_id"]
            isOneToOne: false
            referencedRelation: "subjects"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      trash_batches: {
        Row: {
          created_at: string
          folder_id: string | null
          id: string
          item_count: number
          item_id: string
          item_name: string
          item_type: string
          subject_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          folder_id?: string | null
          id?: string
          item_count?: number
          item_id: string
          item_name: string
          item_type: string
          subject_id?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          folder_id?: string | null
          id?: string
          item_count?: number
          item_id?: string
          item_name?: string
          item_type?: string
          subject_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_preferences: {
        Row: {
          accent: string
          ai_data_consent_at: string | null
          ambient_sound: string
          auto_start_breaks: boolean
          auto_start_focus: boolean
          completion_sound: string
          created_at: string
          dashboard_layout: NonNullable<Json>
          focus_minutes: number
          haptics_enabled: boolean
          last_revision_reminder_on: string | null
          long_break_interval: number
          long_break_minutes: number
          notify_break_reminders: boolean
          notify_exam_reminders: boolean
          notify_revision_reminders: boolean
          notify_session_complete: boolean
          notify_task_reminders: boolean
          revision_reminder_time: string
          short_break_minutes: number
          sound_enabled: boolean
          sound_volume: number
          streak_threshold_minutes: number
          theme: string
          updated_at: string
          user_id: string
          week_starts_on: number
        }
        ComputedFields: never
        Insert: {
          accent?: string
          ai_data_consent_at?: string | null
          ambient_sound?: string
          auto_start_breaks?: boolean
          auto_start_focus?: boolean
          completion_sound?: string
          created_at?: string
          dashboard_layout?: NonNullable<Json>
          focus_minutes?: number
          haptics_enabled?: boolean
          last_revision_reminder_on?: string | null
          long_break_interval?: number
          long_break_minutes?: number
          notify_break_reminders?: boolean
          notify_exam_reminders?: boolean
          notify_revision_reminders?: boolean
          notify_session_complete?: boolean
          notify_task_reminders?: boolean
          revision_reminder_time?: string
          short_break_minutes?: number
          sound_enabled?: boolean
          sound_volume?: number
          streak_threshold_minutes?: number
          theme?: string
          updated_at?: string
          user_id: string
          week_starts_on?: number
        }
        Update: {
          accent?: string
          ai_data_consent_at?: string | null
          ambient_sound?: string
          auto_start_breaks?: boolean
          auto_start_focus?: boolean
          completion_sound?: string
          created_at?: string
          dashboard_layout?: NonNullable<Json>
          focus_minutes?: number
          haptics_enabled?: boolean
          last_revision_reminder_on?: string | null
          long_break_interval?: number
          long_break_minutes?: number
          notify_break_reminders?: boolean
          notify_exam_reminders?: boolean
          notify_revision_reminders?: boolean
          notify_session_complete?: boolean
          notify_task_reminders?: boolean
          revision_reminder_time?: string
          short_break_minutes?: number
          sound_enabled?: boolean
          sound_volume?: number
          streak_threshold_minutes?: number
          theme?: string
          updated_at?: string
          user_id?: string
          week_starts_on?: number
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      app_setting_bigint: { Args: { p_key: string }; Returns: number }
      check_upload: { Args: { p_hash?: string; p_size: number }; Returns: Json }
      consume_rate_limit: { Args: { p_bucket: string }; Returns: Json }
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined }
      empty_trash: { Args: Record<PropertyKey, never>; Returns: number }
      focus_finish: {
        Args: { p_id: string; p_note?: string | null; p_status?: string }
        Returns: Database["public"]["Tables"]["study_sessions"]["Row"]
      }
      focus_interrupt: {
        Args: { p_id: string; p_seconds: number }
        Returns: Database["public"]["Tables"]["study_sessions"]["Row"]
      }
      focus_pause: {
        Args: { p_id: string }
        Returns: Database["public"]["Tables"]["study_sessions"]["Row"]
      }
      focus_resume: {
        Args: { p_id: string }
        Returns: Database["public"]["Tables"]["study_sessions"]["Row"]
      }
      focus_start: {
        Args: {
          p_cycle_number?: number | null
          p_device_id?: string | null
          p_kind?: string
          p_mode: string
          p_planned_seconds?: number | null
          p_subject_id?: string | null
          p_task_id?: string | null
        }
        Returns: Database["public"]["Tables"]["study_sessions"]["Row"]
      }
      get_storage_usage: { Args: Record<PropertyKey, never>; Returns: Json }
      note_needs_auto_snapshot: { Args: { p_note_id: string }; Returns: boolean }
      note_snapshot: { Args: { p_note_id: string; p_reason?: string }; Returns: string }
      restore_note_version: {
        Args: { p_version_id: string }
        Returns: Database["public"]["Tables"]["notes"]["Row"]
      }
      save_note: {
        Args: {
          p_base_version: number
          p_content: Json | null
          p_content_text: string
          p_id: string
          p_title: string
          p_word_count: number
        }
        Returns: Json
      }
      save_note_page: {
        Args: { p_base_version: number; p_id: string; p_images: Json; p_strokes: Json; p_template: string | null }
        Returns: Json
      }
      purge_trash_batch: { Args: { p_batch: string }; Returns: undefined }
      renumber_note_pages: { Args: { p_note_id: string }; Returns: number }
      reorder_folders: { Args: { p_ids: string[] }; Returns: undefined }
      reorder_note_pages: {
        Args: { p_note_id: string; p_page_ids: string[] }
        Returns: undefined
      }
      reorder_subject_groups: { Args: { p_ids: string[] }; Returns: undefined }
      reorder_subjects: {
        Args: { p_group_id: string | null; p_ids: string[] }
        Returns: undefined
      }
      restore_trash_batch: { Args: { p_batch: string }; Returns: Json }
      search_workspace: {
        Args: { p_limit?: number; p_query: string }
        Returns: {
          folder_id: string | null
          id: string
          kind: string
          parent_id: string | null
          rank: number
          subject_id: string | null
          subtitle: string
          title: string
          updated_at: string
        }[]
      }
      study_analytics: { Args: { p_from: string; p_to: string }; Returns: Json }
      review_flashcard: {
        Args: { p_card_id: string; p_duration_ms?: number | null; p_rating: number }
        Returns: Database["public"]["Tables"]["flashcards"]["Row"]
      }
      flashcard_deck_summaries: {
        Args: Record<PropertyKey, never>
        Returns: { deck_id: string; total: number; new_count: number; due_count: number; learning_count: number; next_due_at: string | null }[]
      }
      refresh_achievements: {
        Args: Record<PropertyKey, never>
        Returns: { code: string; progress: number; target: number; unlocked_at: string | null }[]
      }
      refresh_daily_challenges: {
        Args: Record<PropertyKey, never>
        Returns: { code: string; target: number; progress: number; completed_at: string | null; challenge_date: string }[]
      }
      restore_backup_rows: {
        Args: { p_table: string; p_rows: Json; p_source_user: string | null }
        Returns: Json
      }
      study_stats: { Args: { p_days?: number }; Returns: Json }
      subject_summaries: {
        Args: { p_days?: number }
        Returns: {
          deck_count: number
          document_count: number
          focus_seconds: number
          folder_count: number
          last_activity_at: string | null
          note_count: number
          subject_id: string
        }[]
      }
      trash_item: { Args: { p_id: string; p_type: string }; Returns: string }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
