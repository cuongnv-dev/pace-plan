
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "planned_sessions": {
                  Row: {
                    "created_at": string,"id": number,"kind": string,"plan_id": number,"session_date": string,"steps": NonNullable<Json>,"user_id": string,"week_index": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"kind": string,"plan_id": number,"session_date": string,"steps": NonNullable<Json>,"user_id": string,"week_index": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"kind"?: string,"plan_id"?: number,"session_date"?: string,"steps"?: NonNullable<Json>,"user_id"?: string,"week_index"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "planned_sessions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "created_at": string,"disclaimer_accepted_at": string,"id": number,"input": NonNullable<Json>,"max_long_run_km": number,"peak_km": number,"status": string,"user_id": string,"weeks": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"disclaimer_accepted_at": string,"id"?: never,"input": NonNullable<Json>,"max_long_run_km": number,"peak_km": number,"status"?: string,"user_id": string,"weeks": NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"disclaimer_accepted_at"?: string,"id"?: never,"input"?: NonNullable<Json>,"max_long_run_km"?: number,"peak_km"?: number,"status"?: string,"user_id"?: string,"weeks"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "birth_year": number | null,"created_at": string,"display_name": string | null,"height_cm": number | null,"sex": string | null,"updated_at": string,"user_id": string,"weight_kg": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_year"?: number | null,"created_at"?: string,"display_name"?: string | null,"height_cm"?: number | null,"sex"?: string | null,"updated_at"?: string,"user_id": string,"weight_kg"?: number | null
                  }
                  Update: {
                    "birth_year"?: number | null,"created_at"?: string,"display_name"?: string | null,"height_cm"?: number | null,"sex"?: string | null,"updated_at"?: string,"user_id"?: string,"weight_kg"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"results": {
                  Row: {
                    "bad_conditions": boolean,"created_at": string,"distance_m": number,"duration_s": number,"id": number,"result_date": string,"source": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bad_conditions"?: boolean,"created_at"?: string,"distance_m": number,"duration_s": number,"id"?: never,"result_date": string,"source": string,"user_id": string
                  }
                  Update: {
                    "bad_conditions"?: boolean,"created_at"?: string,"distance_m"?: number,"duration_s"?: number,"id"?: never,"result_date"?: string,"source"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"run_logs": {
                  Row: {
                    "avg_hr": number | null,"bad_conditions": boolean,"created_at": string,"distance_m": number,"duration_s": number,"ended_at": string | null,"feel": string | null,"free_run": boolean,"health_uuid": string,"id": number,"notes": string | null,"run_date": string,"session_id": number | null,"started_at": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "avg_hr"?: number | null,"bad_conditions"?: boolean,"created_at"?: string,"distance_m": number,"duration_s": number,"ended_at"?: string | null,"feel"?: string | null,"free_run"?: boolean,"health_uuid": string,"id"?: never,"notes"?: string | null,"run_date": string,"session_id"?: number | null,"started_at": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "avg_hr"?: number | null,"bad_conditions"?: boolean,"created_at"?: string,"distance_m"?: number,"duration_s"?: number,"ended_at"?: string | null,"feel"?: string | null,"free_run"?: boolean,"health_uuid"?: string,"id"?: never,"notes"?: string | null,"run_date"?: string,"session_id"?: number | null,"started_at"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "run_logs_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "planned_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"vdot_history": {
                  Row: {
                    "applied_at": string,"applied_on": string | null,"created_at": string,"id": number,"result_id": number | null,"user_id": string,"vdot": number
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string,"applied_on"?: string | null,"created_at"?: string,"id"?: never,"result_id"?: number | null,"user_id": string,"vdot": number
                  }
                  Update: {
                    "applied_at"?: string,"applied_on"?: string | null,"created_at"?: string,"id"?: never,"result_id"?: number | null,"user_id"?: string,"vdot"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "vdot_history_result_id_fkey"
      columns: ["result_id"]
isOneToOne: false
      referencedRelation: "results"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "create_plan":
{ Args: { "p_disclaimer_accepted": boolean,"p_input": Json,"p_max_long_run_km": number,"p_peak_km": number,"p_sessions": Json,"p_weeks": Json }; Returns: number
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
