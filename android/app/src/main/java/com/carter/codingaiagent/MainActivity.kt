package com.carter.codingaiagent

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.speech.RecognizerIntent
import android.app.DownloadManager
import android.net.Uri
import android.os.Environment
import android.provider.OpenableColumns
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

private val Bg=Color(0xFF07111C)
private val Panel=Color(0xFF101F2D)
private val Cyan=Color(0xFF00D9FF)
private val Muted=Color(0xFF8CA7B8)

class MainActivity:ComponentActivity(){
 override fun onCreate(savedInstanceState:Bundle?){super.onCreate(savedInstanceState);setContent { AgentApp() }}
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable fun AgentApp(){
 val scope= rememberCoroutineScope()
 var prompt by remember { mutableStateOf("") }
 var provider by remember { mutableStateOf("openai") }
 var projectId by remember { mutableStateOf("") }
 var projectName by remember { mutableStateOf("My Android Project") }
 var status by remember { mutableStateOf("Ready") }
 var output by remember { mutableStateOf("Create a project or import a ZIP to begin.") }
 var projects by remember { mutableStateOf(listOf<Pair<String,String>>()) }
 var buildId by remember { mutableStateOf("") }
 var filePath by remember { mutableStateOf("") }
 var fileContent by remember { mutableStateOf("") }
 var showEditor by remember { mutableStateOf(false) }
 val ctx= androidx.compose.ui.platform.LocalContext.current

 val zipPicker=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){ uri: Uri? ->
   if(uri!=null) scope.launch {
     status="Uploading ZIP…"
     try {
       val name=ctx.contentResolver.query(uri,null,null,null,null)?.use { c ->
         val i=c.getColumnIndex(OpenableColumns.DISPLAY_NAME); if(i>=0 && c.moveToFirst()) c.getString(i) else "project.zip"
       } ?: "project.zip"
       val bytes=withContext(Dispatchers.IO){ctx.contentResolver.openInputStream(uri)?.use{it.readBytes()} ?: error("Cannot read ZIP")}
       check(projectId.isNotBlank()){"Create a project first"}
       output=Api.uploadZip(projectId,name,bytes);status="ZIP imported"
     }catch(e:Exception){status="Error";output=e.message ?: "Upload failed"}
   }
 }
 val speech=rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()){ result->
   if(result.resultCode==Activity.RESULT_OK) prompt=result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
 }
 fun runTask(label:String, block:suspend()->String){scope.launch{status=label;try{output=block();status="Done"}catch(e:Exception){status="Error";output=e.message?: "Unknown error"}}}
 fun refresh(){runTask("Loading projects…"){val a=JSONArray(Api.get("/api/projects"));projects=(0 until a.length()).map{val o=a.getJSONObject(it);o.getString("id") to o.getString("name")};"Project history updated"}}
 MaterialTheme(colorScheme=darkColorScheme(primary=Cyan,background=Bg,surface=Panel)){
  Scaffold(containerColor=Bg,topBar={TopAppBar(title={Text("CODING AI AGENT",color=Cyan,fontSize=18.sp)},colors=TopAppBarDefaults.topAppBarColors(containerColor=Bg),actions={IconButton(onClick={refresh()}){Icon(Icons.Default.Refresh,null,tint=Cyan)}})}){pad->
   LazyColumn(Modifier.fillMaxSize().padding(pad).padding(16.dp),verticalArrangement=Arrangement.spacedBy(12.dp)){
    item { Card(colors=CardDefaults.cardColors(containerColor=Panel),shape=RoundedCornerShape(18.dp)){Column(Modifier.padding(16.dp)){
      Text("AI DEVELOPMENT WORKSPACE",color=Cyan,letterSpacing=2.sp,fontSize=11.sp)
      Text("Build apps with AI",color=Color.White,fontSize=24.sp)
      Text("Code • Repair • Compile • Download",color=Muted)
      Spacer(Modifier.height(12.dp))
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){FilterChip(selected=provider=="openai",onClick={provider="openai"},label={Text("OpenAI")});FilterChip(selected=provider=="gemini",onClick={provider="gemini"},label={Text("Gemini")})}
    }}}
    item { Text("PROJECT",color=Cyan,fontSize=12.sp);OutlinedTextField(value=projectName,onValueChange={projectName=it},label={Text("Project name")},modifier=Modifier.fillMaxWidth(),singleLine=true)
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){Button(onClick={runTask("Creating project…"){val o=JSONObject(Api.post("/api/projects",mapOf("name" to projectName)));projectId=o.getString("id");"Created project $projectId"}}){Text("New Project")};Button(onClick={refresh()}){Text("History")}}
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
        OutlinedButton(onClick={zipPicker.launch(arrayOf("application/zip","application/octet-stream"))}){Icon(Icons.Default.FolderOpen,null);Text("Upload ZIP")}
        OutlinedButton(onClick={runTask("Exporting ZIP…"){ "Project ZIP: ${Api.baseUrl}/api/projects/$projectId/export" }}){Text("Export ZIP")}
      }
      if(projectId.isNotBlank()) Text("Active project: $projectId",color=Muted,fontSize=11.sp)
    }
    item { Text("AI CODING REQUEST",color=Cyan,fontSize=12.sp)
      OutlinedTextField(value=prompt,onValueChange={prompt=it},modifier=Modifier.fillMaxWidth().heightIn(min=110.dp),placeholder={Text("Describe the Android app you want…")})
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
       Button(onClick={runTask("AI is coding…"){check(projectId.isNotBlank()){"Create a project first"};Api.post("/api/projects/$projectId/ai",mapOf("prompt" to prompt,"provider" to provider))}}){Icon(Icons.Default.AutoAwesome,null);Text("Generate")}
       OutlinedButton(onClick={val i=Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply{putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);putExtra(RecognizerIntent.EXTRA_LANGUAGE,"id-ID")};speech.launch(i)}){Icon(Icons.Default.Mic,null);Text("Voice")}
      }
    }
    item { Text("BUILD CENTER",color=Cyan,fontSize=12.sp)
      Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
       Button(onClick={runTask("Building debug APK…"){check(projectId.isNotBlank()){"Create a project first"};val o=JSONObject(Api.post("/api/projects/$projectId/build",mapOf("variant" to "debug","autoFix" to true,"provider" to provider)));buildId=o.getString("id");"Build queued: $buildId"}}){Text("Build Debug")}
       OutlinedButton(onClick={runTask("Building release APK…"){check(projectId.isNotBlank()){"Create a project first"};val o=JSONObject(Api.post("/api/projects/$projectId/build",mapOf("variant" to "release","autoFix" to true,"provider" to provider)));buildId=o.getString("id");"Release build queued: $buildId"}}){Text("Build Release")}
      }
      if(buildId.isNotBlank()) OutlinedButton(onClick={runTask("Checking build…"){Api.get("/api/builds/$buildId")}}){Text("Check build status")}
      if(buildId.isNotBlank()) OutlinedButton(onClick={
        val request=DownloadManager.Request(Uri.parse("${Api.baseUrl}/api/builds/$buildId/apk"))
          .setTitle("Coding AI Agent APK").setDescription("Downloading build artifact")
          .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
          .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,"Coding-AI-Agent-$buildId.apk")
        (ctx.getSystemService(android.content.Context.DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
        status="APK download queued"
      }){Icon(Icons.Default.Download,null);Text("Download APK")}
    }
    item { Text("CODE EDITOR",color=Cyan,fontSize=12.sp)
      OutlinedTextField(value=filePath,onValueChange={filePath=it},label={Text("Relative file path")},modifier=Modifier.fillMaxWidth())
      OutlinedButton(onClick={runTask("Opening file…"){val o=JSONObject(Api.get("/api/projects/$projectId/file?path=$filePath"));fileContent=o.getString("content");showEditor=true;"File loaded"}}){Text("Open file")}
      if(showEditor){OutlinedTextField(value=fileContent,onValueChange={fileContent=it},modifier=Modifier.fillMaxWidth().height(220.dp),label={Text("File content")});Button(onClick={runTask("Saving…"){Api.put("/api/projects/$projectId/file",mapOf("path" to filePath,"content" to fileContent));"Saved"}}){Text("Save file")}}
    }
    item { Text("PROJECT HISTORY",color=Cyan,fontSize=12.sp)
      projects.forEach{(id,name)->Row(Modifier.fillMaxWidth().background(Panel,RoundedCornerShape(10.dp)).clickable{projectId=id;projectName=name}.padding(12.dp),horizontalArrangement=Arrangement.SpaceBetween){Text(name,color=Color.White);Text("Open",color=Cyan)}}
    }
    item { Text("STATUS: $status",color=Cyan);Text(output,color=Muted,fontSize=12.sp) }
   }
  }
 }
}
